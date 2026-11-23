import { describe, expect, it } from "vitest";
import type { MatchedLine, PlannedDish, PlannedProduct } from "../planning/types.js";
import type { NutritionInfo } from "../ports/StoreCatalogPort.js";
import { ingredientNutrition, NutritionCalculator } from "./NutritionCalculator.js";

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
