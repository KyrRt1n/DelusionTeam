import { describe, expect, it } from "vitest";

import { MealPlanHttpError } from "./mealPlanClient.js";
import { describeAllergenReason, describePlanUpdateError, formatDateTime, formatNutrient, formatNutritionSource, formatPortionScale, formatServings, formatServingsAccusative, formatGoodsCount, describeStock, dishPurchaseCost, isPriceStale, shoppingListText, pricesCheckedAt } from "./planFormat.js";

describe("plan formatting", () => {
  it("formats saved-plan dates in Ukrainian", () => {
    expect(formatDateTime("2026-11-09T10:00:00.000Z", "Europe/Kyiv")).toMatch(/^9 листопада 2026 р\.(,| о) 12:00$/);
  });

  it("reads the oldest product check without substituting the plan update date", () => {
    const match = (checkedAt: string) => ({ match: { checkedAt } });
    const plan = { updatedAt: "2026-11-10T00:00:00.000Z", matchedIngredients: [match("2026-11-09T12:00:00.000Z"), { match: null }, match("2026-11-09T08:00:00.000Z")] };
    expect(pricesCheckedAt(plan)).toBe("2026-11-09T08:00:00.000Z");
    expect(pricesCheckedAt({ matchedIngredients: [{ match: null }] })).toBeNull();
  });

  it("flags store prices older than a day as possibly changed", () => {
    const now = Date.parse("2026-11-10T12:00:00.000Z");
    expect(isPriceStale("2026-11-10T00:00:00.000Z", now)).toBe(false);
    expect(isPriceStale("2026-11-09T11:00:00.000Z", now)).toBe(true);
    expect(isPriceStale("not a date", now)).toBe(false);
  });

  it("AC-US-5.8-01 labels the standard portion and scaled portions", () => {
    expect(formatPortionScale(1)).toBe("стандартна порція");
    expect(formatPortionScale(1.1)).toBe("×1,1 (+10%)");
    expect(formatPortionScale(0.8)).toBe("×0,8 (−20%)");
    expect(formatPortionScale(2)).toBe("×2 (+100%)");
  });

  it("AC-US-5.4-01 names every nutrition source distinctly", () => {
    expect(formatNutritionSource("product")).toBe("з даних товару");
    expect(formatNutritionSource("reference_estimate")).toBe("довідкова оцінка");
    expect(formatNutritionSource("unknown")).toBe("невідомо");
    expect(formatNutrient(309.6, "ккал")).toBe("310 ккал");
    expect(formatNutrient(41.46, "г")).toBe("41,5 г");
  });

  it("AC-US-5.5-02 explains each allergen warning reason without claiming safety", () => {
    expect(describeAllergenReason("possible_trace", ["lactose", "tree_nuts"])).toBe("може містити сліди: лактоза, горіхи");
    expect(describeAllergenReason("possible_trace", [])).toBe("може містити сліди алергенів");
    expect(describeAllergenReason("composition_missing", ["eggs"])).toBe("склад товару невідомий");
    expect(describeAllergenReason("product_not_matched", ["eggs"])).toBe("товар не підібрано");
    expect(describeAllergenReason("composition_unrecognized", ["eggs"])).toBe("склад не вдалося перевірити");
  });

  it("AC-US-5.8-03 tells the user the previous numbers were kept after a failed resize", () => {
    expect(describePlanUpdateError(new Error("network"), "resize")).toContain("Попередні кількості й підсумок збережено");
    expect(describePlanUpdateError(new MealPlanHttpError(400, "VALIDATION_FAILED", "resize", { field: "direction", reason: "limit" }), "resize")).toContain("межі");
    expect(describePlanUpdateError(new MealPlanHttpError(424, "PROVIDER_UNAVAILABLE", "resize"), "resize")).toContain("тимчасово недоступний");
    expect(describePlanUpdateError(new MealPlanHttpError(429, "RATE_LIMITED", "resize"), "resize")).toContain("Забагато запитів");
    expect(describePlanUpdateError(new MealPlanHttpError(401, "AUTH_EXPIRED", "resize"), "resize")).toContain("Увійдіть");
  });

  it("AC-US-6.3-03 explains that the ingredient stays unchanged when no replacement exists", () => {
    expect(describePlanUpdateError(new MealPlanHttpError(404, "PRODUCT_NOT_FOUND", "replace"), "replace")).toBe("Придатної заміни немає — інгредієнт лишається без змін.");
    expect(describePlanUpdateError(new MealPlanHttpError(404, "MEAL_PLAN_NOT_FOUND", "replace"), "replace")).toBe("План не знайдено у вашому акаунті.");
    expect(describePlanUpdateError(new Error("x"), "replace")).toBe("Не вдалося підібрати заміну. План лишився без змін.");
  });
});

describe("describeStock", () => {
  it("shows the store count only when the store reports it", () => {
    expect(describeStock({ inStock: true, stock: { amount: 16, unit: "pcs" } })).toBe("У наявності: 16 шт");
    expect(describeStock({ inStock: true, stock: { amount: 5.25, unit: "kg" } })).toBe("У наявності: 5,25 кг");
    expect(describeStock({ inStock: true, stock: null })).toBe("Є в наявності");
    expect(describeStock({ inStock: false, stock: { amount: 0, unit: "pcs" } })).toBe("Немає в наявності");
  });
});

describe("formatServings", () => {
  it.each([
    [1, "1 порція"], [2, "2 порції"], [4, "4 порції"], [5, "5 порцій"], [11, "11 порцій"],
    [12, "12 порцій"], [14, "14 порцій"], [21, "21 порція"], [22, "22 порції"], [111, "111 порцій"],
  ])("%i -> %s", (count, text) => expect(formatServings(count)).toBe(text));

  it("uses the accusative after «на»", () => {
    expect(formatServingsAccusative(1)).toBe("1 порцію");
    expect(formatServingsAccusative(3)).toBe("3 порції");
    expect(formatServingsAccusative(11)).toBe("11 порцій");
  });
});

describe("formatGoodsCount", () => {
  it.each([
    [0, "0 товарів"], [1, "1 товар"], [3, "3 товари"], [5, "5 товарів"], [12, "12 товарів"], [21, "21 товар"], [24, "24 товари"],
  ])("%i -> %s", (count, text) => expect(formatGoodsCount(count)).toBe(text));
});

describe("dish purchase cost (US-5.2)", () => {
  const dish = { dishId: "d1", ingredients: [{ ingredientId: "a", optional: false }, { ingredientId: "b", optional: false }, { ingredientId: "herbs", optional: true }] };
  const matched = (ingredientId: string, match: { quantity: number; price: number } | null, dishId = "d1") => ({ dishId, ingredientId, match });

  it("AC-US-5.2-01 sums whole packages, not the grams used", () => {
    const plan = { dishes: [dish], matchedIngredients: [matched("a", { quantity: 2, price: 40 }), matched("b", { quantity: 1, price: 25 }), matched("x", { quantity: 3, price: 99 }, "d2")] };
    expect(dishPurchaseCost(plan, "d1")).toEqual({ total: 105, missingCount: 0 });
  });

  it("AC-US-5.2-02 reports missing required products and keeps kopecks exact", () => {
    const plan = { dishes: [dish], matchedIngredients: [matched("a", { quantity: 3, price: 33.3 }), matched("b", null), matched("herbs", null)] };
    expect(dishPurchaseCost(plan, "d1")).toEqual({ total: 99.9, missingCount: 1 });
  });
});

describe("shopping list text (US-6.5, simplified)", () => {
  const plan = {
    dishes: [{ title: "Омлет", ingredients: [{ ingredientId: "eggs", canonicalName: "яйця" }, { ingredientId: "herbs", canonicalName: "зелень" }] }],
    shoppingList: { items: [{ name: "Яйця С1, 10 шт", quantity: 1, packageSize: 10, packageUnit: "pcs" as const, lineTotal: 72 }], missingIngredientIds: ["herbs"], isComplete: false },
    summary: { totalPrice: 72, budget: 250 },
    catalog: { isDemoData: true },
  };

  it("lists whole packages with prices, missing items and an honest total", () => {
    const text = shoppingListText(plan);
    expect(text).toContain("Cooksi · список покупок (демо-ціни)");
    expect(text).toContain("☐ Яйця С1, 10 шт — 1 × 10 шт — 72,00 грн");
    expect(text).toContain("Не підібрано: зелень");
    expect(text).toContain("Знайдені товари: 72,00 грн · бюджет 250,00 грн");
    expect(text).not.toContain("Разом");
  });
});
