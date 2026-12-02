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
  it("AC-US-5.8-01: a larger portion (+10%) crosses the package boundary", () => {
    const { original, dishes, list } = resize(480, 1, "larger");
    expect(dishes[0]?.ingredients[0]?.amount).toBe(528);
    expect(list.items[0]).toMatchObject({ quantity: 2, lineTotal: 80, requiredAmount: 528, leftoverAmount: 472 });
    expect(list.summary).toMatchObject({ totalPrice: 80, isOverBudget: false });
    // composition, appliances and time are unchanged
    expect(dishes[0]?.requiredAppliances).toEqual(original[0]?.requiredAppliances);
    expect(dishes[0]?.minutes).toBe(original[0]?.minutes);
    expect(dishes[0]?.ingredients.map((ingredient) => ingredient.canonicalName)).toEqual(["гречана крупа"]);
  });

  it("AC-US-5.8-02: a smaller portion (-10%) does not reduce whole packages and never multiplies the price by 0.9", () => {
    const { dishes, list } = resize(700, 2, "smaller");
    expect(dishes[0]?.ingredients[0]?.amount).toBe(630);
    expect(list.items[0]).toMatchObject({ quantity: 2, lineTotal: 80, leftoverAmount: 370 });
    expect(list.summary.totalPrice).toBe(80);
  });

  it("scales from the original amount, so repeated presses do not drift", () => {
    const once = resizeDishes([dishWith(400)], 1.1);
    const back = resizeDishes(once, 1);
    expect(back[0]?.ingredients[0]?.amount).toBe(400);
    expect(back[0]?.ingredients[0]?.baseAmount).toBe(400);
  });

  it("keeps pieces whole and at least one", () => {
    const eggs: PlannedDish = { ...dishWith(1), ingredients: [{ ingredientId: "e", canonicalName: "яйця курячі", amount: 3, unit: "pcs", optional: false }] };
    expect(resizeDishes([eggs], 0.75)[0]?.ingredients[0]?.amount).toBe(2);
    expect(resizeDishes([eggs], 0.1)[0]?.ingredients[0]?.amount).toBe(1);
  });

  it("scales a fraction of a piece instead of jumping to a whole one", () => {
    const egg = (amount: number): PlannedDish => ({
      ...dishWith(1), ingredients: [{ ingredientId: "e", canonicalName: "яйця курячі", amount, unit: "pcs", optional: false }],
    });
    expect(resizeDishes([egg(0.25)], 0.9)[0]?.ingredients[0]?.amount).toBe(0.225);
    expect(resizeDishes([egg(0.5)], 0.9)[0]?.ingredients[0]?.amount).toBe(0.45);
    expect(resizeDishes([egg(0.5)], 1.1)[0]?.ingredients[0]?.amount).toBe(0.55);
    const smaller = resizeDishes([egg(0.25)], 0.9);
    expect(resizeDishes(smaller, 1)[0]?.ingredients[0]?.amount).toBe(0.25);
  });

  it("re-evaluates the budget after a larger portion (US-6.2)", () => {
    const dishes = resizeDishes([dishWith(900)], 1.2);
    const list = BasketService.buildShoppingList(dishes, resizeLines(dishes, [lineFor(2)]), 100);
    expect(list.items[0]?.quantity).toBe(3);
    expect(list.summary).toMatchObject({ totalPrice: 120, isOverBudget: true, overBudgetBy: 20 });
  });

  it("steps by exactly 0.1 in both directions without float noise", () => {
    const smaller: number[] = [];
    let scale = 1;
    for (let press = 0; press < 5; press += 1) smaller.push((scale = nextPortionScale(scale, "smaller")));
    expect(smaller).toEqual([0.9, 0.8, 0.7, 0.6, 0.5]);
    expect(canResize(scale, "smaller")).toBe(false);
    expect(() => nextPortionScale(scale, "smaller")).toThrow(PortionLimitError);
    const larger: number[] = [];
    scale = 1;
    for (let press = 0; press < 10; press += 1) larger.push((scale = nextPortionScale(scale, "larger")));
    expect(larger).toEqual([1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2]);
    expect(canResize(scale, "larger")).toBe(false);
    expect(nextPortionScale(nextPortionScale(1, "larger"), "smaller")).toBe(1);
  });

  it("snaps a legacy off-grid scale (0.75 from the old 0.75/1.3 factors) back onto the 0.1 grid", () => {
    expect(nextPortionScale(0.75, "smaller")).toBe(0.7);
    expect(nextPortionScale(1.69, "larger")).toBe(1.8);
  });
});
