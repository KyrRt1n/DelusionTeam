// MealPlanService — orchestrates planning runs and later changes of a saved plan:
// dishes -> products -> (one cheapening) -> persist (US-4.3, US-5.6, US-6.1, US-6.2), list and reopen
// (US-5.7), product replacement (US-6.3) and portion resize (US-5.8).
// Domain code: talks to the outside only through StoreCatalogPort and the repository port.

import { randomUUID } from "node:crypto";
import { BasketService } from "../basket/BasketService.js";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import { ReplacementService } from "../catalog/ReplacementService.js";
import { nextPortionScale, resizeDishes, resizeLines, type ResizeDirection } from "../nutrition/PortionEstimator.js";
import type { StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import type { Allergen, UserProfile } from "../profile/types.js";
import { normalizeExclusions } from "./exclusions.js";
import type { MealPlanner } from "./MealPlanner.js";
import type { CatalogProvider, MatchedLine, MealPlanStatus, PlannedDish, StoredMealPlan } from "./types.js";

export interface MealPlanSummary {
  id: string;
  status: MealPlanStatus;
  createdAt: Date;
  updatedAt: Date;
  budget: number;
  totalPrice: number;
  servings: number;
  portionScale: number;
  branchId: string | null;
  catalogProvider: CatalogProvider;
  dishTitles: string[];
}

export interface MealPlanRepository {
  save(plan: StoredMealPlan): Promise<void>;
  /** returns null for a missing plan AND for a plan owned by another user */
  findById(userId: string, id: string): Promise<StoredMealPlan | null>;
  /** own plans only, newest first */
  list(userId: string, limit: number): Promise<MealPlanSummary[]>;
  /**
   * Atomically replaces the stored plan (dishes, lines, totals) if it is the user's AND still has
   * `expectedUpdatedAt` (optimistic concurrency): "conflict" means another change was stored first.
   */
  update(plan: StoredMealPlan, expectedUpdatedAt: Date): Promise<UpdateResult>;
}

export type UpdateResult = "updated" | "missing" | "conflict";

/** Extra checks a change must pass before it is stored (the HTTP layer validates its response here). */
export interface ChangeOptions {
  validate?: (plan: StoredMealPlan) => void;
}

/** Thrown when concurrent changes keep colliding; nothing is stored. */
export class PlanUpdateConflictError extends Error {
  constructor() {
    super("The plan was changed concurrently");
    this.name = "PlanUpdateConflictError";
  }
}

const MAX_UPDATE_ATTEMPTS = 3;

/** The catalog a user plans with: Silpo when their account is linked, otherwise the mock (demo data). */
export interface CatalogContext {
  catalog: StoreCatalogPort;
  provider: CatalogProvider;
  isDemoData: boolean;
}
export type CatalogResolver = (userId: string) => Promise<CatalogContext>;

/** The plan was matched in a catalog that is not available to the user any more. */
export class PlanCatalogUnavailableError extends Error {
  constructor(readonly planProvider: CatalogProvider) {
    super(`The ${planProvider} catalog of this plan is not available`);
    this.name = "PlanCatalogUnavailableError";
  }
}

export const MAX_LISTED_PLANS = 50;

export class MealPlanService {
  constructor(
    private readonly repository: MealPlanRepository,
    private readonly planner: MealPlanner,
    private readonly resolveCatalog: CatalogResolver,
    private readonly newId: () => string = randomUUID,
    private readonly now: () => Date = () => new Date(),
  ) {}

  catalogFor(userId: string): Promise<CatalogContext> {
    return this.resolveCatalog(userId);
  }

  /** Builds a plan without storing it, so the caller can validate its response before save(). */
  async draft(profile: UserProfile, branchId: string, context?: CatalogContext): Promise<StoredMealPlan> {
    const { catalog, provider } = context ?? (await this.resolveCatalog(profile.userId));
    const dishes = this.planner.plan(profile);
    const constraints = { allergens: profile.allergens, exclusions: normalizeExclusions(profile.exclusions) };
    const matched = await new CatalogMatcher(catalog).match(branchId, dishes, constraints);
    const lines = await new BasketService(catalog).cheapenOnce(
      branchId,
      dishes,
      matched,
      profile.budgetPerDay,
      profile.exclusions,
      profile.allergens,
    );
    const createdAt = this.now();
    return this.withTotals(
      {
        id: this.newId(),
        userId: profile.userId,
        status: "ready",
        branchId,
        catalogProvider: provider,
        portionScale: 1,
        allergens: [...profile.allergens],
        exclusions: [...profile.exclusions],
        budget: profile.budgetPerDay,
        servings: profile.servings,
        goal: profile.goal,
        totalPrice: 0,
        createdAt,
        updatedAt: createdAt,
        dishes,
        lines,
      },
      dishes,
      lines,
    );
  }

  save(plan: StoredMealPlan): Promise<void> {
    return this.repository.save(plan);
  }

  get(userId: string, id: string): Promise<StoredMealPlan | null> {
    return this.repository.findById(userId, id);
  }

  list(userId: string, limit = MAX_LISTED_PLANS): Promise<MealPlanSummary[]> {
    return this.repository.list(userId, Math.min(Math.max(1, limit), MAX_LISTED_PLANS));
  }

  /**
   * US-6.3: switches one ingredient to the best acceptable other product and stores the plan.
   * The plan's allergen and exclusion snapshot is widened with the user's CURRENT preferences, so an
   * allergen added after planning (or a legacy plan without a snapshot) is still respected.
   * Returns null when the plan is not the user's. Errors leave the stored plan unchanged.
   */
  async replaceProduct(
    userId: string,
    planId: string,
    ingredientId: string,
    current: { allergens: readonly Allergen[]; exclusions: readonly string[] } = { allergens: [], exclusions: [] },
    options: ChangeOptions = {},
  ): Promise<StoredMealPlan | null> {
    const context = await this.resolveCatalog(userId);
    return this.change(userId, planId, options, async (plan) => {
      if (context.provider !== plan.catalogProvider) throw new PlanCatalogUnavailableError(plan.catalogProvider);
      const branchId = plan.branchId ?? (await this.defaultBranch(context.catalog));
      const widened = {
        ...plan,
        branchId,
        allergens: [...new Set([...plan.allergens, ...current.allergens])],
        exclusions: [...new Set([...plan.exclusions, ...current.exclusions])],
      };
      const lines = await new ReplacementService(context.catalog).replace(widened, branchId, ingredientId);
      return { plan: widened, dishes: plan.dishes, lines };
    });
  }

  /** US-5.8: scales the whole plan by 0.75 / 1.3 from its original amounts; products stay the same. */
  async resize(userId: string, planId: string, direction: ResizeDirection, options: ChangeOptions = {}): Promise<StoredMealPlan | null> {
    return this.change(userId, planId, options, async (plan) => {
      const portionScale = nextPortionScale(plan.portionScale, direction);
      const dishes = resizeDishes(plan.dishes, portionScale);
      return { plan: { ...plan, portionScale }, dishes, lines: resizeLines(dishes, plan.lines) };
    });
  }

  /**
   * Read -> compute -> validate -> store with optimistic concurrency. A concurrent change (two quick
   * "Більше" presses) makes the next attempt start from the stored result, so no change is lost.
   */
  private async change(
    userId: string,
    planId: string,
    options: ChangeOptions,
    compute: (plan: StoredMealPlan) => Promise<{ plan: StoredMealPlan; dishes: PlannedDish[]; lines: MatchedLine[] }>,
  ): Promise<StoredMealPlan | null> {
    for (let attempt = 0; attempt < MAX_UPDATE_ATTEMPTS; attempt += 1) {
      const stored = await this.repository.findById(userId, planId);
      if (!stored) return null;
      const { plan, dishes, lines } = await compute(stored);
      const updatedAt = new Date(Math.max(this.now().getTime(), stored.updatedAt.getTime() + 1));
      const next = this.withTotals({ ...plan, updatedAt }, dishes, lines);
      options.validate?.(next);
      const result = await this.repository.update(next, stored.updatedAt);
      if (result === "updated") return next;
      if (result === "missing") return null;
    }
    throw new PlanUpdateConflictError();
  }

  private withTotals(plan: StoredMealPlan, dishes: PlannedDish[], lines: MatchedLine[]): StoredMealPlan {
    const { summary } = BasketService.buildShoppingList(dishes, lines, plan.budget);
    return { ...plan, dishes, lines, totalPrice: summary.totalPrice, status: summary.isOverBudget ? "over_budget" : "ready" };
  }

  private async defaultBranch(catalog: StoreCatalogPort): Promise<string> {
    const [first] = await catalog.listBranches({});
    if (!first) throw new PlanCatalogUnavailableError("mock");
    return first.branchId;
  }
}
