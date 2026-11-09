import { describe, expect, it } from "vitest";
import { MockCatalogAdapter } from "../../infra/catalog/MockCatalogAdapter.js";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import type { MatchedLine, PlannedDish, PlannedProduct } from "../planning/types.js";
import { BasketService } from "./BasketService.js";

const checkedAt = "2026-11-09T10:00:00.000Z";
const flour = (size: number, price: number): PlannedProduct => ({
  providerProductId: `flour-${size}`,
  name: `Борошно, ${size} г`,
  packageSize: size,
  packageUnit: "g",
  price,
  checkedAt,
});

function dishOf(amount: number, id = "i1"): PlannedDish {
  return {
    dishId: "d1",
    title: "Тест",
    mealSlot: "dinner",
    requiredAppliances: ["stove"],
    minutes: 10,
    ingredients: [{ ingredientId: id, canonicalName: "борошно", amount, unit: "g", optional: false }],
    steps: [{ order: 1, instruction: "Готуйте" }],
    containsAllergens: [],
  };
}

const line = (product: PlannedProduct | null, quantity: number, id = "i1"): MatchedLine => ({
  dishId: "d1",
  ingredientId: id,
  product,
  quantity,
  replacementOf: null,
});

describe("BasketService.buildShoppingList", () => {
  it("shows whole packages, line total and leftover (AC-US-6.1-01, AC-US-6.4-01)", () => {
    const list = BasketService.buildShoppingList([dishOf(750)], [line(flour(500, 40), 2)], 250);
    expect(list.items[0]).toMatchObject({ quantity: 2, price: 40, lineTotal: 80, requiredAmount: 750, purchasedAmount: 1000, leftoverAmount: 250 });
    expect(list.summary.totalPrice).toBe(80);
  });

  it("buys one package when the need equals the package size (AC-US-6.1-02)", () => {
    const list = BasketService.buildShoppingList([dishOf(500)], [line(flour(500, 40), 1)], 250);
    expect(list.items[0]).toMatchObject({ quantity: 1, leftoverAmount: 0 });
  });

  it("flags a missing ingredient and does not call the sum a full receipt (AC-US-6.1-03)", () => {
    const list = BasketService.buildShoppingList([dishOf(500)], [line(null, 0)], 250);
    expect(list.missingIngredientIds).toEqual(["i1"]);
    expect(list.isComplete).toBe(false);
    expect(list.summary.totalPrice).toBe(0);
  });

  it("does not treat a total equal to the budget as over budget (AC-US-6.2-01)", () => {
    const list = BasketService.buildShoppingList([dishOf(500)], [line(flour(500, 250), 1)], 250);
    expect(list.summary).toMatchObject({ isOverBudget: false, overBudgetBy: 0 });
  });

  it("reports the exact overrun (AC-US-6.2-03)", () => {
    const list = BasketService.buildShoppingList([dishOf(500)], [line(flour(500, 260), 1)], 250);
    expect(list.summary).toMatchObject({ isOverBudget: true, overBudgetBy: 10, totalPrice: 260 });
  });

  it("merges ingredients that share a product into one purchase", () => {
    const dish = dishOf(300);
    dish.ingredients.push({ ingredientId: "i2", canonicalName: "борошно", amount: 300, unit: "g", optional: false });
    const product = flour(500, 40);
    const list = BasketService.buildShoppingList([dish], [line(product, 1, "i1"), line(product, 1, "i2")], 250);
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ quantity: 2, lineTotal: 80, leftoverAmount: 400, ingredientIds: ["i1", "i2"] });
  });
});

describe("BasketService.cheapenOnce", () => {
  const catalog = new MockCatalogAdapter(undefined, undefined, () => new Date(checkedAt));
  const matcher = new CatalogMatcher(catalog);
  const basket = new BasketService(catalog);
  const chickenDish: PlannedDish = {
    dishId: "d1",
    title: "Курка",
    mealSlot: "dinner",
    requiredAppliances: ["stove"],
    minutes: 20,
    ingredients: [{ ingredientId: "chicken", canonicalName: "куряче філе", amount: 400, unit: "g", optional: false }],
    steps: [{ order: 1, instruction: "Смажте" }],
    containsAllergens: [],
  };

  it("swaps the priciest product for a cheaper in-stock replacement once and marks it", async () => {
    const lines = await matcher.match("vasylkivska", [chickenDish]);
    expect(lines[0]?.product?.providerProductId).toBe("mock-chicken-fillet-500");

    const cheaper = await basket.cheapenOnce("vasylkivska", [chickenDish], lines, 90);
    expect(cheaper[0]?.product?.providerProductId).toBe("mock-chicken-thigh-450");
    expect(cheaper[0]?.replacementOf).toBe("mock-chicken-fillet-500");
    expect(BasketService.buildShoppingList([chickenDish], cheaper, 90).summary.totalPrice).toBe(89);
  });

  it("never swaps in a replacement that matches the user's exclusions", async () => {
    const lines = await matcher.match("vasylkivska", [chickenDish]);
    const after = await basket.cheapenOnce("vasylkivska", [chickenDish], lines, 90, ["  СТЕГН"]);
    expect(after).toBe(lines);
    expect(after[0]?.product?.providerProductId).toBe("mock-chicken-fillet-500");
  });

  it("leaves the plan unchanged when it fits the budget", async () => {
    const lines = await matcher.match("vasylkivska", [chickenDish]);
    expect(await basket.cheapenOnce("vasylkivska", [chickenDish], lines, 500)).toBe(lines);
  });

  it("still reports the overrun when one attempt is not enough (AC-US-6.2-03)", async () => {
    const lines = await matcher.match("vasylkivska", [chickenDish]);
    const after = await basket.cheapenOnce("vasylkivska", [chickenDish], lines, 50);
    expect(BasketService.buildShoppingList([chickenDish], after, 50).summary.isOverBudget).toBe(true);
  });
});

describe("CatalogMatcher", () => {
  const catalog = new MockCatalogAdapter(undefined, undefined, () => new Date(checkedAt));
  const matcher = new CatalogMatcher(catalog);

  it("prefers the package with the smallest leftover and skips out-of-stock products", async () => {
    const dish: PlannedDish = { ...dishOf(400), ingredients: [{ ingredientId: "c", canonicalName: "куряче філе", amount: 400, unit: "g", optional: false }] };
    const [matched] = await matcher.match("vasylkivska", [dish]);
    expect(matched).toMatchObject({ quantity: 1, product: { providerProductId: "mock-chicken-fillet-500", price: 99.9 } });
  });

  it("skips a product with an unusable package size instead of failing the whole plan", async () => {
    const broken = new CatalogMatcher(
      new MockCatalogAdapter(
        [
          { providerProductId: "bad", name: "Брак", category: "x", matches: ["куряче філе"], packageSize: 0, packageUnit: "g", price: 1, inStock: true },
          { providerProductId: "ok", name: "Добрий", category: "x", matches: ["куряче філе"], packageSize: 500, packageUnit: "g", price: 50, inStock: true },
        ],
        undefined,
        () => new Date(checkedAt),
      ),
    );
    const dish: PlannedDish = { ...dishOf(400), ingredients: [{ ingredientId: "c", canonicalName: "куряче філе", amount: 400, unit: "g", optional: false }] };
    const [matched] = await broken.match("vasylkivska", [dish]);
    expect(matched?.product?.providerProductId).toBe("ok");
  });

  it("returns a null product when the item is not sold at the branch", async () => {
    const dish: PlannedDish = { ...dishOf(10), ingredients: [{ ingredientId: "g", canonicalName: "зелень", amount: 10, unit: "g", optional: true }] };
    const [matched] = await matcher.match("antonovycha", [dish]);
    expect(matched).toMatchObject({ product: null, quantity: 0 });
  });
});
