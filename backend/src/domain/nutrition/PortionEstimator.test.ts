import { describe, expect, it } from "vitest";
import { BasketService } from "../basket/BasketService.js";
import type { MatchedLine, PlannedDish } from "../planning/types.js";
import { canResize, nextPortionScale, PortionLimitError, resizeDishes, resizeLines } from "./PortionEstimator.js";

const dishWith = (amount: number): PlannedDish => ({
  dishId: "d1",
  title: "Гречка",
  mealSlot: "dinner",
  requiredAppliances: ["stove"],
  minutes: 20,
  ingredients: [{ ingredientId: "i1", canonicalName: "гречана крупа", amount, unit: "g", optional: false }],
  steps: [{ order: 1, instruction: "Варіть" }],
  containsAllergens: [],
});

const lineFor = (quantity: number): MatchedLine => ({
  dishId: "d1",
  ingredientId: "i1",
  quantity,
  replacementOf: null,
  product: { providerProductId: "p500", name: "Крупа, 500 г", packageSize: 500, packageUnit: "g", price: 40, checkedAt: "2026-11-23T10:00:00.000Z" },
});

function resize(amount: number, quantity: number, direction: "smaller" | "larger") {
  const original = [dishWith(amount)];
  const scale = nextPortionScale(1, direction);
  const dishes = resizeDishes(original, scale);
  const lines = resizeLines(dishes, [lineFor(quantity)]);
  return { original, dishes, list: BasketService.buildShoppingList(dishes, lines, 100) };
}

describe("PortionEstimator (US-5.8)", () => {
  it("AC-US-5.8-01: a larger portion crosses the package boundary", () => {
    const { original, dishes, list } = resize(400, 1, "larger");
    expect(dishes[0]?.ingredients[0]?.amount).toBe(520);
    expect(list.items[0]).toMatchObject({ quantity: 2, lineTotal: 80, requiredAmount: 520, leftoverAmount: 480 });
    expect(list.summary).toMatchObject({ totalPrice: 80, isOverBudget: false });
    // composition, appliances and time are unchanged
    expect(dishes[0]?.requiredAppliances).toEqual(original[0]?.requiredAppliances);
    expect(dishes[0]?.minutes).toBe(original[0]?.minutes);
    expect(dishes[0]?.ingredients.map((ingredient) => ingredient.canonicalName)).toEqual(["гречана крупа"]);
  });

  it("AC-US-5.8-02: a smaller portion does not reduce whole packages and never multiplies the price by 0.75", () => {
    const { dishes, list } = resize(700, 2, "smaller");
    expect(dishes[0]?.ingredients[0]?.amount).toBe(525);
    expect(list.items[0]).toMatchObject({ quantity: 2, lineTotal: 80, leftoverAmount: 475 });
    expect(list.summary.totalPrice).toBe(80);
  });

  it("scales from the original amount, so repeated presses do not drift", () => {
    const once = resizeDishes([dishWith(400)], 1.3);
    const back = resizeDishes(once, 1);
    expect(back[0]?.ingredients[0]?.amount).toBe(400);
    expect(back[0]?.ingredients[0]?.baseAmount).toBe(400);
  });

  it("keeps pieces whole and at least one", () => {
    const eggs: PlannedDish = { ...dishWith(1), ingredients: [{ ingredientId: "e", canonicalName: "яйця курячі", amount: 3, unit: "pcs", optional: false }] };
    expect(resizeDishes([eggs], 0.75)[0]?.ingredients[0]?.amount).toBe(2);
    expect(resizeDishes([eggs], 0.1)[0]?.ingredients[0]?.amount).toBe(1);
  });

  it("re-evaluates the budget after a larger portion (US-6.2)", () => {
    const dishes = resizeDishes([dishWith(900)], 1.3);
    const list = BasketService.buildShoppingList(dishes, resizeLines(dishes, [lineFor(2)]), 100);
    expect(list.items[0]?.quantity).toBe(3);
    expect(list.summary).toMatchObject({ totalPrice: 120, isOverBudget: true, overBudgetBy: 20 });
  });

  it("bounds the cumulative scale", () => {
    let scale = 1;
    for (let press = 0; press < 3; press += 1) scale = nextPortionScale(scale, "smaller");
    expect(scale).toBeCloseTo(0.422, 3);
    expect(canResize(scale, "smaller")).toBe(false);
    expect(() => nextPortionScale(scale, "smaller")).toThrow(PortionLimitError);
    expect(canResize(scale, "larger")).toBe(true);
  });
});
