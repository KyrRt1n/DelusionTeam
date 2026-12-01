// MealPlanner — deterministic selection of dishes from recipe templates.
// Filters by appliances (strict subset), time, allergens and exclusions; scales by servings.
// No LLM: prices, totals and allergen decisions are always computed by code.

import { randomUUID } from "node:crypto";
import type { Allergen, Appliance } from "../profile/types.js";
import { round3 } from "../catalog/packages.js";
import { ConstraintValidator } from "./ConstraintValidator.js";
import { suggestRelaxations, type ConditionSuggestion } from "./conditionAdvice.js";
import { RECIPES } from "./recipes.js";
import type { MealSlot, PlannedDish, RecipeTemplate } from "./types.js";

export const MAX_DISHES = 2;

export class NoMatchingDishesError extends Error {
  /** US-4.4: deterministic changes of the conditions that would let Cooksi plan; never relaxes allergens. */
  constructor(readonly suggestions: ConditionSuggestion[] = []) {
    super("No dishes match the appliances, time, allergens and exclusions");
    this.name = "NoMatchingDishesError";
  }
}

export interface PlannerInput {
  appliances: readonly Appliance[];
  maxCookingMinutes: number;
  allergens: readonly Allergen[];
  exclusions: readonly string[];
  servings: number;
}

/** Prefer distinct meal slots so the day is not two breakfasts; then fill by catalog order. */
function prioritize(eligible: RecipeTemplate[]): RecipeTemplate[] {
  const chosen: RecipeTemplate[] = [];
  const remaining: RecipeTemplate[] = [];
  const slots = new Set<MealSlot>();
  for (const recipe of eligible) {
    if (!slots.has(recipe.mealSlot)) {
      chosen.push(recipe);
      slots.add(recipe.mealSlot);
    } else {
      remaining.push(recipe);
    }
  }
  return [...chosen, ...remaining];
}

/** Stable sort: never-used recipes keep catalog order in front, then older uses before newer ones. */
function leastRecentlyUsedFirst(recipes: RecipeTemplate[], recentPlans: ReadonlyArray<readonly string[]>): RecipeTemplate[] {
  const lastUsed = new Map<string, number>();
  recentPlans.forEach((titles, age) => {
    for (const title of titles) if (!lastUsed.has(title)) lastUsed.set(title, age);
  });
  const age = (recipe: RecipeTemplate) => lastUsed.get(recipe.title) ?? Number.POSITIVE_INFINITY;
  return [...recipes].sort((left, right) => age(right) - age(left));
}

export class MealPlanner {
  constructor(
    private readonly recipes: readonly RecipeTemplate[] = RECIPES,
    private readonly newId: () => string = randomUUID,
  ) {}

  /**
   * `recentPlans` — dish titles of the user's latest plans, newest first. Eligible recipes are ordered least
   * recently used first (never offered, then the ones offered longest ago, ties in catalog order), so repeated
   * runs with the same conditions cycle through every eligible recipe, not only the first few. Recipes are only
   * deprioritised, never dropped, and the order stays deterministic for the same input and history.
   */
  plan(input: PlannerInput, recentPlans: ReadonlyArray<readonly string[]> = []): PlannedDish[] {
    const eligible = this.eligible(input, this.recipes, recentPlans);
    if (eligible.length === 0) throw new NoMatchingDishesError(suggestRelaxations(this.recipes, input));
    return eligible.slice(0, MAX_DISHES).map((recipe) => this.toDish(recipe, input.servings));
  }

  library(additional: readonly RecipeTemplate[]): RecipeTemplate[] {
    const recipes = new Map(this.recipes.map((recipe) => [recipe.id, recipe]));
    for (const recipe of additional) recipes.set(recipe.id, recipe);
    return [...recipes.values()];
  }

  eligible(input: PlannerInput, recipes: readonly RecipeTemplate[] = this.recipes, recentPlans: ReadonlyArray<readonly string[]> = []): RecipeTemplate[] {
    const validator = new ConstraintValidator();
    return prioritize(leastRecentlyUsedFirst(recipes.filter((recipe) => validator.validate(recipe, input).length === 0), recentPlans));
  }

  toDish(recipe: RecipeTemplate, servings: number): PlannedDish {
    return {
      dishId: this.newId(),
      title: recipe.title,
      mealSlot: recipe.mealSlot,
      requiredAppliances: [...recipe.requiredAppliances],
      minutes: recipe.minutes,
      ingredients: recipe.ingredients.map((ingredient) => ({
        ingredientId: this.newId(),
        canonicalName: ingredient.canonicalName,
        amount: round3(ingredient.amountPerServing * servings),
        unit: ingredient.unit,
        optional: ingredient.optional ?? false,
      })),
      steps: recipe.steps.map((instruction, index) => ({ order: index + 1, instruction })),
      containsAllergens: [...recipe.containsAllergens],
      attribution: recipe.attribution ? { ...recipe.attribution } : null,
    };
  }
}
