// MealPlanService — orchestrates one planning run: dishes -> products -> (one cheapening) -> persist.
// Domain code: talks to the outside only through StoreCatalogPort (via matcher/basket) and the repository port.

import { randomUUID } from "node:crypto";
import { BasketService } from "../basket/BasketService.js";
import type { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import type { UserProfile } from "../profile/types.js";
import type { MealPlanner } from "./MealPlanner.js";
import type { StoredMealPlan } from "./types.js";

export interface MealPlanRepository {
  save(plan: StoredMealPlan): Promise<void>;
  /** returns null for a missing plan AND for a plan owned by another user */
  findById(userId: string, id: string): Promise<StoredMealPlan | null>;
}

export class MealPlanService {
  constructor(
    private readonly repository: MealPlanRepository,
    private readonly planner: MealPlanner,
    private readonly matcher: CatalogMatcher,
    private readonly basket: BasketService,
    private readonly newId: () => string = randomUUID,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Builds a plan without storing it, so the caller can validate its response before save(). */
  async draft(profile: UserProfile, branchId: string): Promise<StoredMealPlan> {
    const dishes = this.planner.plan(profile);
    const matched = await this.matcher.match(branchId, dishes);
    const lines = await this.basket.cheapenOnce(branchId, dishes, matched, profile.budgetPerDay, profile.exclusions);
    const { summary } = BasketService.buildShoppingList(dishes, lines, profile.budgetPerDay);

    return {
      id: this.newId(),
      userId: profile.userId,
      status: summary.isOverBudget ? "over_budget" : "ready",
      budget: profile.budgetPerDay,
      servings: profile.servings,
      goal: profile.goal,
      totalPrice: summary.totalPrice,
      createdAt: this.now(),
      dishes,
      lines,
    };
  }

  save(plan: StoredMealPlan): Promise<void> {
    return this.repository.save(plan);
  }

  get(userId: string, id: string): Promise<StoredMealPlan | null> {
    return this.repository.findById(userId, id);
  }
}
