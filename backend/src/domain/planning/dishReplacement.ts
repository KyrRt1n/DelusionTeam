// US-5.1: another dish instead of one in a saved plan. Candidates are ready recipes that pass the user's
// CURRENT conditions (widened with the plan's allergen and exclusion snapshot), are not already in the plan,
// and whose required products exist at the plan's store. Prices come from the catalog, never from an LLM.

import { hasDirectConflict } from "../allergens/allergenCheck.js";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import { resizeDishes } from "../nutrition/PortionEstimator.js";
import type { StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import type { Allergen, UserProfile } from "../profile/types.js";
import { normalizeExclusions } from "./exclusions.js";
import type { MealPlanner, PlannerInput } from "./MealPlanner.js";
import type { MatchedLine, MealSlot, PlannedDish, RecipeTemplate, StoredMealPlan } from "./types.js";

/** Alternatives shown for one dish. */
export const MAX_DISH_ALTERNATIVES = 3;
/** Recipes matched against the store per request at most, matched or not (each costs catalog calls). */
export const MAX_ALTERNATIVE_ATTEMPTS = 18;

export class DishNotInPlanError extends Error {
  constructor(readonly dishId: string) {
    super("The dish is not part of the plan");
    this.name = "DishNotInPlanError";
  }
}

/** The chosen recipe no longer fits the conditions or its products are missing; the plan is unchanged. */
export class RecipeUnavailableError extends Error {
  constructor(readonly recipeId: string) {
    super("The recipe cannot replace this dish");
    this.name = "RecipeUnavailableError";
  }
}

export interface DishAlternative {
  recipeId: string;
  title: string;
  mealSlot: MealSlot;
  minutes: number;
  requiredAppliances: string[];
  /** whole packages for this dish alone (US-5.2), in UAH */
  estimatedCost: number;
  attribution: { name: string; url: string } | null;
}

export type MatchedDish = { dish: PlannedDish; lines: MatchedLine[] };

/** The user's current conditions plus the plan's snapshot: a later allergen is respected, an old one is kept. */
export function replacementConstraints(plan: StoredMealPlan, profile: UserProfile): PlannerInput {
  return {
    appliances: profile.appliances,
    maxCookingMinutes: profile.maxCookingMinutes,
    allergens: [...new Set<Allergen>([...plan.allergens, ...profile.allergens])],
    exclusions: [...new Set([...plan.exclusions, ...profile.exclusions])],
    servings: plan.servings,
  };
}

export function findDish(plan: StoredMealPlan, dishId: string): PlannedDish {
  const dish = plan.dishes.find((candidate) => candidate.dishId === dishId);
  if (!dish) throw new DishNotInPlanError(dishId);
  return dish;
}

/** Eligible recipes not in the plan, same meal slot first, then least recently used (planner order). */
export function alternativeRecipes(
  plan: StoredMealPlan, dish: PlannedDish, constraints: PlannerInput, planner: MealPlanner,
  library: readonly RecipeTemplate[], recentPlans: ReadonlyArray<readonly string[]>,
): RecipeTemplate[] {
  const inPlan = new Set(plan.dishes.map((candidate) => candidate.title));
  const eligible = planner.eligible(constraints, library, recentPlans).filter((recipe) => !inPlan.has(recipe.title));
  return [...eligible.filter((recipe) => recipe.mealSlot === dish.mealSlot), ...eligible.filter((recipe) => recipe.mealSlot !== dish.mealSlot)];
}

/** Matches a recipe at the plan's store with the plan's portion; null when a required product is missing. */
export async function matchRecipe(
  recipe: RecipeTemplate, plan: StoredMealPlan, branchId: string, catalog: StoreCatalogPort,
  constraints: PlannerInput, planner: MealPlanner,
): Promise<MatchedDish | null> {
  const [dish] = resizeDishes([{ ...planner.toDish(recipe, plan.servings), source: "template" }], plan.portionScale);
  if (!dish) return null;
  const lines = await new CatalogMatcher(catalog).match(branchId, [dish], {
    allergens: constraints.allergens,
    exclusions: normalizeExclusions(constraints.exclusions),
  });
  const products = new Map(lines.map((line) => [line.ingredientId, line.product]));
  const complete = dish.ingredients.every((ingredient) => {
    const product = products.get(ingredient.ingredientId);
    return product ? !hasDirectConflict(constraints.allergens, product) : ingredient.optional;
  });
  return complete ? { dish, lines } : null;
}

/**
 * Up to MAX_DISH_ALTERNATIVES matched alternatives, in candidate order. Recipes the store cannot supply do not
 * take a place; MAX_ALTERNATIVE_ATTEMPTS bounds the match calls.
 */
export async function collectAlternatives(
  candidates: readonly RecipeTemplate[], match: (recipe: RecipeTemplate) => Promise<MatchedDish | null>,
): Promise<DishAlternative[]> {
  const alternatives: DishAlternative[] = [];
  for (const recipe of candidates.slice(0, MAX_ALTERNATIVE_ATTEMPTS)) {
    const matched = await match(recipe);
    if (matched) alternatives.push(toAlternative(recipe, matched));
    if (alternatives.length === MAX_DISH_ALTERNATIVES) break;
  }
  return alternatives;
}

export function costOf(lines: readonly MatchedLine[]): number {
  const cents = lines.reduce((sum, line) => sum + (line.product ? Math.round(line.product.price * 100) * line.quantity : 0), 0);
  return cents / 100;
}

export function toAlternative(recipe: RecipeTemplate, matched: MatchedDish): DishAlternative {
  return {
    recipeId: recipe.id,
    title: recipe.title,
    mealSlot: recipe.mealSlot,
    minutes: recipe.minutes,
    requiredAppliances: [...recipe.requiredAppliances],
    estimatedCost: costOf(matched.lines),
    attribution: recipe.attribution ? { ...recipe.attribution } : null,
  };
}

/** The plan with `dishId` swapped for the matched dish; lines of the old dish are dropped. */
export function swapDish(plan: StoredMealPlan, dishId: string, matched: MatchedDish): { dishes: PlannedDish[]; lines: MatchedLine[] } {
  const old = findDish(plan, dishId);
  const oldIngredients = new Set(old.ingredients.map((ingredient) => ingredient.ingredientId));
  return {
    dishes: plan.dishes.map((dish) => (dish.dishId === dishId ? matched.dish : dish)),
    lines: [...plan.lines.filter((line) => !oldIngredients.has(line.ingredientId)), ...matched.lines],
  };
}
