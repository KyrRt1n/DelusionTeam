// MealPlanner — deterministic selection of dishes from recipe templates.
// Filters by appliances (strict subset), time, allergens and exclusions; scales by servings.
// No LLM: prices, totals and allergen decisions are always computed by code.

import { randomUUID } from "node:crypto";
import type { Allergen, Appliance } from "../profile/types.js";
import { round3 } from "../catalog/packages.js";
import { matchesExclusion, normalizeExclusions } from "./exclusions.js";
import { RECIPES } from "./recipes.js";
import type { MealSlot, PlannedDish, RecipeTemplate } from "./types.js";

export const MAX_DISHES = 2;

export class NoMatchingDishesError extends Error {
  constructor() {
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


function isEligible(recipe: RecipeTemplate, input: PlannerInput, exclusions: string[]): boolean {
  if (!recipe.requiredAppliances.every((appliance) => input.appliances.includes(appliance))) return false;
  if (recipe.minutes > input.maxCookingMinutes) return false;
  if (recipe.containsAllergens.some((allergen) => input.allergens.includes(allergen))) return false;
  return ![recipe.title, ...recipe.ingredients.map((ingredient) => ingredient.canonicalName)].some((name) =>
    matchesExclusion(name, exclusions),
  );
}

/** Prefer distinct meal slots so the day is not two breakfasts; then fill by catalog order. */
function pick(eligible: RecipeTemplate[]): RecipeTemplate[] {
  const chosen: RecipeTemplate[] = [];
  const slots = new Set<MealSlot>();
  for (const recipe of eligible) {
    if (chosen.length < MAX_DISHES && !slots.has(recipe.mealSlot)) {
      chosen.push(recipe);
      slots.add(recipe.mealSlot);
    }
  }
  for (const recipe of eligible) {
    if (chosen.length < MAX_DISHES && !chosen.includes(recipe)) chosen.push(recipe);
  }
  return chosen;
}

export class MealPlanner {
  constructor(
    private readonly recipes: readonly RecipeTemplate[] = RECIPES,
    private readonly newId: () => string = randomUUID,
  ) {}

  /**
   * `recentTitles` — dishes of the user's latest plans: eligible recipes not among them go first, so
   * repeated runs with the same conditions rotate dishes. They are only deprioritised, never dropped,
   * and the result stays deterministic for the same input and history.
   */
  plan(input: PlannerInput, recentTitles: ReadonlySet<string> = new Set()): PlannedDish[] {
    const exclusions = normalizeExclusions(input.exclusions);
    const eligible = this.recipes.filter((recipe) => isEligible(recipe, input, exclusions));
    if (eligible.length === 0) throw new NoMatchingDishesError();
    const ordered = [
      ...eligible.filter((recipe) => !recentTitles.has(recipe.title)),
      ...eligible.filter((recipe) => recentTitles.has(recipe.title)),
    ];

    return pick(ordered).map((recipe) => ({
      dishId: this.newId(),
      title: recipe.title,
      mealSlot: recipe.mealSlot,
      requiredAppliances: [...recipe.requiredAppliances],
      minutes: recipe.minutes,
      ingredients: recipe.ingredients.map((ingredient) => ({
        ingredientId: this.newId(),
        canonicalName: ingredient.canonicalName,
        amount: round3(ingredient.amountPerServing * input.servings),
        unit: ingredient.unit,
        optional: ingredient.optional ?? false,
      })),
      steps: recipe.steps.map((instruction, index) => ({ order: index + 1, instruction })),
      containsAllergens: [...recipe.containsAllergens],
      source: recipe.source ? { ...recipe.source } : null,
    }));
  }
}
