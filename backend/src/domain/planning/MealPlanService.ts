// MealPlanService — orchestrates planning runs and later changes of a saved plan:
// dishes -> products -> (one cheapening) -> persist (US-4.3, US-5.6, US-6.1, US-6.2), list and reopen
// (US-5.7), product replacement (US-6.3) and portion resize (US-5.8).
// Domain code: talks to the outside only through StoreCatalogPort and the repository port.

import { randomUUID } from "node:crypto";
import { BasketService } from "../basket/BasketService.js";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import { ReplacementService } from "../catalog/ReplacementService.js";
import { nextPortionScale, resizeDishes, resizeLines, type ResizeDirection } from "../nutrition/PortionEstimator.js";
import { isProductNotFound, type ProductDetails, type StoreCatalogPort } from "../ports/StoreCatalogPort.js";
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
  /** removes the plan with everything in it; false when it is missing or belongs to another user */
  delete(userId: string, id: string): Promise<boolean>;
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

/** The product card was asked for a product that is not part of the plan. */
export class ProductNotInPlanError extends Error {
  constructor(readonly providerProductId: string) {
    super("The product is not part of the plan");
    this.name = "ProductNotInPlanError";
  }
}

/** Live store data of one product of a saved plan, at the plan's branch. */
export interface PlanProductCard {
  plan: StoredMealPlan;
  branchId: string;
  branchName: string | null;
  details: ProductDetails;
}

const MAX_UPDATE_ATTEMPTS = 3;

/** The catalog a user plans with: Silpo when their account is linked, otherwise the mock (demo data). */
export interface CatalogContext {
  catalog: StoreCatalogPort;
  provider: CatalogProvider;
  isDemoData: boolean;
}
export type CatalogResolver = (userId: string) => Promise<CatalogContext>;

type DraftProfile = Pick<UserProfile, "userId" | "allergens" | "exclusions" | "budgetPerDay" | "servings" | "goal">;

/** Applies the same catalog, basket and budget rules to a transient set of planned dishes. */
export async function draftMealPlan(
  profile: DraftProfile,
  branchId: string,
  { catalog, provider }: CatalogContext,
  dishes: PlannedDish[],
  newId: () => string = randomUUID,
  now: () => Date = () => new Date(),
): Promise<StoredMealPlan> {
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
  const createdAt = now();
  const { summary } = BasketService.buildShoppingList(dishes, lines, profile.budgetPerDay);
  return {
    id: newId(),
    userId: profile.userId,
    status: summary.isOverBudget ? "over_budget" : "ready",
    branchId,
    catalogProvider: provider,
    portionScale: 1,
    allergens: [...profile.allergens],
    exclusions: [...profile.exclusions],
    budget: profile.budgetPerDay,
    servings: profile.servings,
    goal: profile.goal,
    totalPrice: summary.totalPrice,
    createdAt,
    updatedAt: createdAt,
    dishes,
    lines,
  };
}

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
    const resolved = context ?? (await this.resolveCatalog(profile.userId));
    const dishes = this.planner.plan(profile);
    return draftMealPlan(profile, branchId, resolved, dishes, this.newId, this.now);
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

  /** Deletes the user's own plan; false when there is nothing of theirs to delete. */
  delete(userId: string, id: string): Promise<boolean> {
    return this.repository.delete(userId, id);
  }

  /**
   * Product card: current photo, price and stock of a product of the plan, read from the plan's store
   * and branch (never from another catalog). A product the branch no longer offers is shown from the
   * stored plan data as "not in stock", without invented stock or photo.
   * Returns null when the plan is not the user's.
   */
  async productCard(userId: string, planId: string, providerProductId: string): Promise<PlanProductCard | null> {
    const plan = await this.repository.findById(userId, planId);
    if (!plan) return null;
    const stored = plan.lines.find((line) => line.product?.providerProductId === providerProductId)?.product;
    if (!stored) throw new ProductNotInPlanError(providerProductId);
    const context = await this.resolveCatalog(userId);
    if (context.provider !== plan.catalogProvider) throw new PlanCatalogUnavailableError(plan.catalogProvider);
    const branchId = plan.branchId ?? (await this.defaultBranch(context.catalog));
    const [branch] = await context.catalog.listBranches({ branchId });
    let details: ProductDetails;
    try {
      details = await context.catalog.getProductDetails(branchId, providerProductId);
    } catch (error) {
      if (!isProductNotFound(error)) throw error;
      details = {
        ingredientId: "",
        providerProductId,
        name: stored.name,
        packageSize: stored.packageSize,
        packageUnit: stored.packageUnit,
        price: stored.price,
        inStock: false,
        checkedAt: this.now().toISOString(),
        nutritionPer100g: stored.nutritionPer100g ?? null,
        composition: stored.composition ?? null,
        imageUrl: null,
        productUrl: null,
        oldPrice: null,
        stock: null,
      };
    }
    return { plan, branchId, branchName: branch?.displayName ?? null, details };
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

  /** US-5.8: changes the whole plan by ±10% of its original amounts per press; products stay the same. */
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
