// NutritionCalculator — nutrition of plan ingredients, dishes and the whole plan (US-5.4).
// Values come ONLY from product data (per 100 g / 100 ml); nothing is estimated or invented.
// Missing data stays "unknown" and makes the total explicitly incomplete instead of becoming zeros.

import { baseUnitOf, normalizeToBaseUnit } from "../catalog/packages.js";
import type { NutritionInfo } from "../ports/StoreCatalogPort.js";
import type { MatchedLine, PlannedDish, PlannedIngredient } from "../planning/types.js";
import type { ActivityLevel, Goal, Sex, UserProfile } from "../profile/types.js";

export const ACTIVITY_COEFFICIENTS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  high: 1.725,
  very_high: 1.9,
};

export const GOAL_MODIFIERS: Record<Goal, number> = {
  lose_weight: 0.825,
  maintain: 1.0,
  gain_muscle: 1.125,
};

export const MACRO_SPLIT = { protein: 0.275, fat: 0.275, carbs: 0.45 } as const;
export const NUTRITION_TOLERANCE_RATIO = 0.05 as const;

export interface DailyNutritionTarget {
  userId: string;
  bmrKcal: number;
  tdeeKcal: number;
  targetKcal: number;
  targetProteinG: number;
  targetFatG: number;
  targetCarbsG: number;
  toleranceRatio: typeof NUTRITION_TOLERANCE_RATIO;
  isManualOverride: boolean;
  computedAt: string;
}

export type PromptNutritionTargets = Omit<DailyNutritionTarget, "userId" | "computedAt">;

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

/** Basal metabolic rate via Mifflin–St Jeor (COOKBOOK_CONSTRAINTS.md §1.2). */
export function computeBmr(sex: Sex, ageYears: number, heightCm: number, weightKg: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  if (sex === "male") return base + 5;
  if (sex === "female") return base - 161;
  return (base + 5 + (base - 161)) / 2;
}

/** Total daily energy expenditure (COOKBOOK_CONSTRAINTS.md §1.3). */
export function computeTdee(bmrKcal: number, activityLevel: ActivityLevel): number {
  return bmrKcal * ACTIVITY_COEFFICIENTS[activityLevel];
}

/** Daily calorie target with goal modifier applied (COOKBOOK_CONSTRAINTS.md §1.4). */
export function computeTargetKcal(tdeeKcal: number, goal: Goal): number {
  return tdeeKcal * GOAL_MODIFIERS[goal];
}

/** Macro gram targets from target calories using MACRO_SPLIT (COOKBOOK_CONSTRAINTS.md §1.5). */
export function computeMacroSplit(targetKcal: number): { targetProteinG: number; targetFatG: number; targetCarbsG: number } {
  return {
    targetProteinG: (targetKcal * MACRO_SPLIT.protein) / 4,
    targetFatG: (targetKcal * MACRO_SPLIT.fat) / 9,
    targetCarbsG: (targetKcal * MACRO_SPLIT.carbs) / 4,
  };
}

/** Computes a user's DailyNutritionTarget, honoring manualOverride when set (COOKBOOK_CONSTRAINTS.md §1.6). */
export function computeDailyNutritionTarget(profile: UserProfile, now: Date = new Date()): DailyNutritionTarget {
  const rawBmr = computeBmr(profile.sex, profile.ageYears, profile.heightCm, profile.weightKg);
  const rawTdee = computeTdee(rawBmr, profile.activityLevel);
  const override = profile.manualOverride;

  let targetKcal: number;
  let targetProteinG: number;
  let targetFatG: number;
  let targetCarbsG: number;
  let isManualOverride: boolean;

  if (override) {
    targetKcal = override.kcal;
    targetProteinG = override.proteinG;
    targetFatG = override.fatG;
    targetCarbsG = override.carbsG;
    isManualOverride = true;
  } else {
    const rawTargetKcal = computeTargetKcal(rawTdee, profile.goal);
    const macros = computeMacroSplit(rawTargetKcal);
    targetKcal = round1(rawTargetKcal);
    targetProteinG = round1(macros.targetProteinG);
    targetFatG = round1(macros.targetFatG);
    targetCarbsG = round1(macros.targetCarbsG);
    isManualOverride = false;
  }

  return {
    userId: profile.userId,
    bmrKcal: round1(rawBmr),
    tdeeKcal: round1(rawTdee),
    targetKcal,
    targetProteinG,
    targetFatG,
    targetCarbsG,
    toleranceRatio: NUTRITION_TOLERANCE_RATIO,
    isManualOverride,
    computedAt: now.toISOString(),
  };
}

/** Strips userId and computedAt before passing nutrition targets to the Codex prompt. */
export function toPromptNutritionTargets(target: DailyNutritionTarget): PromptNutritionTargets {
  return {
    bmrKcal: target.bmrKcal,
    tdeeKcal: target.tdeeKcal,
    targetKcal: target.targetKcal,
    targetProteinG: target.targetProteinG,
    targetFatG: target.targetFatG,
    targetCarbsG: target.targetCarbsG,
    toleranceRatio: target.toleranceRatio,
    isManualOverride: target.isManualOverride,
  };
}
