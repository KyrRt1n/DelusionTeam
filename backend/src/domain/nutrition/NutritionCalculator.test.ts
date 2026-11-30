import { describe, expect, it } from "vitest";
import type { MatchedLine, PlannedDish, PlannedProduct } from "../planning/types.js";
import type { NutritionInfo } from "../ports/StoreCatalogPort.js";
import type { UserProfile } from "../profile/types.js";
import {
  ACTIVITY_COEFFICIENTS,
  computeDailyNutritionTarget,
  computeTargetKcal,
  computeTdee,
  GOAL_MODIFIERS,
  ingredientNutrition,
  NutritionCalculator,
  toPromptNutritionTargets,
} from "./NutritionCalculator.js";

const product = (id: string, nutritionPer100g: NutritionInfo | null): PlannedProduct => ({
  providerProductId: id,
  name: id,
  packageSize: 500,
  packageUnit: "g",
  price: 50,
  checkedAt: "2026-11-23T10:00:00.000Z",
  nutritionPer100g,
  composition: null,
});

const dish: PlannedDish = {
  dishId: "d1",
  title: "Курка з гречкою",
  mealSlot: "dinner",
  requiredAppliances: ["stove"],
  minutes: 25,
  ingredients: [
    { ingredientId: "chicken", canonicalName: "куряче філе", amount: 400, unit: "g", optional: false },
    { ingredientId: "oil", canonicalName: "соняшникова олія", amount: 20, unit: "ml", optional: false },
    { ingredientId: "eggs", canonicalName: "яйця курячі", amount: 2, unit: "pcs", optional: false },
  ],
  steps: [{ order: 1, instruction: "Готуйте" }],
  containsAllergens: [],
};

const line = (ingredientId: string, value: PlannedProduct | null): MatchedLine => ({
  dishId: "d1",
  ingredientId,
  product: value,
  quantity: value ? 1 : 0,
  replacementOf: null,
});

describe("NutritionCalculator (US-5.4)", () => {
  it("AC-US-5.4-01: computes values from product data for the amount actually used", () => {
    const lines = [line("chicken", product("c", { kcal: 110, proteinG: 23.1, fatG: 1.9, carbsG: 0 }))];
    const chicken = dish.ingredients[0];
    if (!chicken) throw new Error("fixture");
    expect(ingredientNutrition(chicken, lines[0], 2)).toEqual({
      source: "product",
      perServing: { kcal: 220, proteinG: 46.2, fatG: 3.8, carbsG: 0 },
    });
  });

  it("AC-US-5.4-02: unknown data is never replaced by zeros and marks the total incomplete", () => {
    const lines = [
      line("chicken", product("c", { kcal: 110, proteinG: 23.1, fatG: 1.9, carbsG: 0 })),
      line("oil", product("o", null)),
      line("eggs", product("e", { kcal: 157, proteinG: 12.7, fatG: 11.5, carbsG: 0.7 })),
    ];
    const totals = NutritionCalculator.forDish(dish, lines, 2);
    expect(totals.isComplete).toBe(false);
    expect(totals.source).toBe("product");
    // oil has no data, eggs are counted in pieces with no known weight -> both unknown
    expect(totals.unknownIngredientIds).toEqual(["oil", "eggs"]);
    expect(totals.total).toEqual({ kcal: 440, proteinG: 92.4, fatG: 7.6, carbsG: 0 });
    const oil = dish.ingredients[1];
    if (!oil) throw new Error("fixture");
    expect(ingredientNutrition(oil, lines[1], 2)).toEqual({ source: "unknown", perServing: null });
  });

  it("treats an unmatched ingredient as unknown and never reports zeros when nothing is known", () => {
    const totals = NutritionCalculator.forPlan([dish], [line("chicken", null)], 1);
    expect(totals.isComplete).toBe(false);
    expect(totals.unknownIngredientIds).toContain("chicken");
    expect(totals).toMatchObject({ source: "unknown", perServing: null, total: null });
  });

  it("is complete with source product when every ingredient has data", () => {
    const single: PlannedDish = { ...dish, ingredients: dish.ingredients.slice(0, 2) };
    const lines = [
      line("chicken", product("c", { kcal: 110, proteinG: 23.1, fatG: 1.9, carbsG: 0 })),
      line("oil", product("o", { kcal: 899, proteinG: 0, fatG: 99.9, carbsG: 0 })),
    ];
    const totals = NutritionCalculator.forDish(single, lines, 2);
    expect(totals).toMatchObject({ isComplete: true, source: "product", unknownIngredientIds: [] });
    expect(totals.total?.kcal).toBeCloseTo(440 + 179.8, 1);
    expect(totals.perServing?.kcal).toBeCloseTo((440 + 179.8) / 2, 1);
  });
});

const demoProfile: UserProfile = {
  userId: "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d",
  sex: "male",
  ageYears: 25,
  heightCm: 180,
  weightKg: 73,
  targetWeightKg: null,
  activityLevel: "moderate",
  goal: "maintain",
  manualOverride: null,
  isDemoProfile: true,
  appliances: ["stove"],
  budgetPerDay: 500,
  budgetLevel: null,
  servings: 2,
  maxCookingMinutes: 30,
  allergens: [],
  exclusions: [],
  goalFreeText: null,
  updatedAt: "2026-11-26T00:00:00.000Z",
};

describe("DailyNutritionTarget (COOKBOOK_CONSTRAINTS.md §1)", () => {
  it("applies exact activity coefficients and goal modifiers", () => {
    expect(ACTIVITY_COEFFICIENTS).toEqual({
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      high: 1.725,
      very_high: 1.9,
    });
    expect(GOAL_MODIFIERS).toEqual({
      lose_weight: 0.825,
      maintain: 1.0,
      gain_muscle: 1.125,
    });
    expect(computeTdee(1735, "moderate")).toBeCloseTo(2689.25, 5);
    expect(computeTargetKcal(2689.25, "lose_weight")).toBeCloseTo(2218.63125, 5);
    expect(computeTargetKcal(2689.25, "gain_muscle")).toBeCloseTo(3025.40625, 5);
  });

  it("computes DailyNutritionTarget from anthropometrics and strips PII for prompt targets", () => {
    const fixedNow = new Date("2026-11-30T10:00:00.000Z");
    const target = computeDailyNutritionTarget(demoProfile, fixedNow);
    expect(target).toEqual({
      userId: demoProfile.userId,
      bmrKcal: 1735,
      tdeeKcal: 2689.3,
      targetKcal: 2689.3,
      targetProteinG: 184.9,
      targetFatG: 82.2,
      targetCarbsG: 302.5,
      toleranceRatio: 0.05,
      isManualOverride: false,
      computedAt: "2026-11-30T10:00:00.000Z",
    });

    const promptTargets = toPromptNutritionTargets(target);
    expect(promptTargets).toEqual({
      bmrKcal: 1735,
      tdeeKcal: 2689.3,
      targetKcal: 2689.3,
      targetProteinG: 184.9,
      targetFatG: 82.2,
      targetCarbsG: 302.5,
      toleranceRatio: 0.05,
      isManualOverride: false,
    });
    expect("userId" in promptTargets).toBe(false);
    expect("computedAt" in promptTargets).toBe(false);
  });

  it("honors manualOverride directly while still reporting computed BMR and TDEE", () => {
    const fixedNow = new Date("2026-11-30T10:00:00.000Z");
    const target = computeDailyNutritionTarget({
      ...demoProfile,
      goal: "lose_weight",
      manualOverride: { kcal: 1950, proteinG: 140, fatG: 65, carbsG: 201 },
    }, fixedNow);
    expect(target).toEqual({
      userId: demoProfile.userId,
      bmrKcal: 1735,
      tdeeKcal: 2689.3,
      targetKcal: 1950,
      targetProteinG: 140,
      targetFatG: 65,
      targetCarbsG: 201,
      toleranceRatio: 0.05,
      isManualOverride: true,
      computedAt: "2026-11-30T10:00:00.000Z",
    });
  });
});
