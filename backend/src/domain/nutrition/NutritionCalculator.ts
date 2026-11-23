// NutritionCalculator — nutrition of plan ingredients, dishes and the whole plan (US-5.4).
// Values come ONLY from product data (per 100 g / 100 ml); nothing is estimated or invented.
// Missing data stays "unknown" and makes the total explicitly incomplete instead of becoming zeros.

import { baseUnitOf, normalizeToBaseUnit } from "../catalog/packages.js";
import type { NutritionInfo } from "../ports/StoreCatalogPort.js";
import type { MatchedLine, PlannedDish, PlannedIngredient } from "../planning/types.js";

export type NutritionSource = "product" | "reference_estimate" | "unknown";

export interface IngredientNutrition {
  source: NutritionSource;
  /** for one serving of the plan; null when source is "unknown" */
  perServing: NutritionInfo | null;
}

export interface NutritionTotals {
  /** sum over the ingredients with known data only; null when no ingredient has data (never zeros) */
  perServing: NutritionInfo | null;
  total: NutritionInfo | null;
  /** false when at least one ingredient has unknown nutrition: the sums are a lower bound */
  isComplete: boolean;
  /** the weakest source among the summed ingredients; "unknown" when nothing could be summed */
  source: NutritionSource;
  unknownIngredientIds: string[];
}

const round1 = (value: number): number => Math.round(value * 10) / 10;
const ZERO: NutritionInfo = { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 };

function scale(info: NutritionInfo, factor: number): NutritionInfo {
  return {
    kcal: round1(info.kcal * factor),
    proteinG: round1(info.proteinG * factor),
    fatG: round1(info.fatG * factor),
    carbsG: round1(info.carbsG * factor),
  };
}

function add(left: NutritionInfo, right: NutritionInfo): NutritionInfo {
  return {
    kcal: round1(left.kcal + right.kcal),
    proteinG: round1(left.proteinG + right.proteinG),
    fatG: round1(left.fatG + right.fatG),
    carbsG: round1(left.carbsG + right.carbsG),
  };
}

/** Whole amount of the ingredient in the plan. Pieces have no known weight, so they are unknown. */
export function ingredientNutritionTotal(ingredient: PlannedIngredient, line: MatchedLine | undefined): NutritionInfo | null {
  const per100 = line?.product?.nutritionPer100g;
  if (!per100) return null;
  if (baseUnitOf(ingredient.unit) === "pcs") return null;
  // Liquids: providers state nutrition per 100 ml, so ml are summed as-is (no density is assumed).
  return scale(per100, normalizeToBaseUnit(ingredient.amount, ingredient.unit) / 100);
}

export function ingredientNutrition(ingredient: PlannedIngredient, line: MatchedLine | undefined, servings: number): IngredientNutrition {
  const total = ingredientNutritionTotal(ingredient, line);
  return total
    ? { source: "product", perServing: scale(total, 1 / Math.max(1, servings)) }
    : { source: "unknown", perServing: null };
}

function totals(ingredients: PlannedIngredient[], lineById: Map<string, MatchedLine>, servings: number): NutritionTotals {
  let total = ZERO;
  const unknownIngredientIds: string[] = [];
  for (const ingredient of ingredients) {
    const value = ingredientNutritionTotal(ingredient, lineById.get(ingredient.ingredientId));
    if (value) total = add(total, value);
    else unknownIngredientIds.push(ingredient.ingredientId);
  }
  const known = ingredients.length - unknownIngredientIds.length;
  return {
    total: known > 0 ? total : null,
    perServing: known > 0 ? scale(total, 1 / Math.max(1, servings)) : null,
    isComplete: unknownIngredientIds.length === 0,
    source: known > 0 ? "product" : "unknown",
    unknownIngredientIds,
  };
}

export const NutritionCalculator = {
  forDish(dish: PlannedDish, lines: MatchedLine[], servings: number): NutritionTotals {
    return totals(dish.ingredients, new Map(lines.map((line) => [line.ingredientId, line])), servings);
  },
  forPlan(dishes: PlannedDish[], lines: MatchedLine[], servings: number): NutritionTotals {
    return totals(
      dishes.flatMap((dish) => dish.ingredients),
      new Map(lines.map((line) => [line.ingredientId, line])),
      servings,
    );
  },
};
