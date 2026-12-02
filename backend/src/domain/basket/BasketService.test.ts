import { describe, expect, it } from "vitest";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import type { ProductMatch, StoreCatalogPort } from "../ports/StoreCatalogPort.js";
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

type FakeProduct = Omit<ProductMatch, "ingredientId" | "checkedAt"> & { category: string; matches: string[]; notSoldAt?: string[] };

/** In-memory StoreCatalogPort: the domain is tested through the port, not through an infra adapter. */
function fakeCatalog(products: FakeProduct[]): StoreCatalogPort {
  const toMatch = (product: FakeProduct, ingredientId: string): ProductMatch => ({
    ingredientId,
    providerProductId: product.providerProductId,
    name: product.name,
    packageSize: product.packageSize,
    packageUnit: product.packageUnit,
    price: product.price,
    inStock: product.inStock,
    checkedAt,
  });
  const sold = (product: FakeProduct, branchId: string) => !(product.notSoldAt ?? []).includes(branchId);
  const unsupported = () => Promise.reject(new Error("not used in these tests"));
  return {
    listBranches: async () => [],
    searchProducts: async (branchId, items) =>
      items.flatMap((item) =>
        products.filter((product) => product.matches.includes(item.canonicalName) && sold(product, branchId)).map((product) => toMatch(product, item.ingredientId)),
      ),
    // Deliberately returns out-of-stock products too: skipping them is the domain's job.
    findReplacements: async (branchId, providerProductId) => {
      const original = products.find((product) => product.providerProductId === providerProductId);
      return products
        .filter((product) => product.category === original?.category && product.providerProductId !== providerProductId && sold(product, branchId))
        .sort((left, right) => left.price - right.price)
        .map((product) => toMatch(product, ""));
    },
    // No product data in these tests: details are "not found", so nutrition/composition stay unknown.
    getProductDetails: () => Promise.reject(Object.assign(new Error("no details"), { name: "ProductNotFoundError" })),
    addItemsToCart: unsupported,
    getCart: unsupported,
  };
}

const poultry = (id: string, name: string, matches: string[], packageSize: number, packageUnit: "g" | "kg", price: number, inStock = true): FakeProduct => ({
  providerProductId: id, name, category: "poultry", matches, packageSize, packageUnit, price, inStock,
});
const PRODUCTS: FakeProduct[] = [
  poultry("mock-chicken-fillet-500", "Філе куряче охолоджене, 500 г", ["куряче філе"], 500, "g", 99.9),
  poultry("mock-chicken-fillet-1000", "Філе куряче охолоджене, 1 кг", ["куряче філе"], 1, "kg", 189.9),
  poultry("mock-chicken-fillet-organic-400", "Філе куряче органічне, 400 г", ["куряче філе"], 400, "g", 60, false),
  poultry("mock-turkey-fillet-450", "Філе індички охолоджене, 450 г", [], 450, "g", 105),
  poultry("mock-chicken-thigh-450", "Стегно куряче без кістки, 450 г", ["курячі стегна"], 450, "g", 89),
  { providerProductId: "mock-herbs-50", name: "Зелень, 50 г", category: "greens", matches: ["зелень"], packageSize: 50, packageUnit: "g", price: 22, inStock: true, notSoldAt: ["antonovycha"] },
];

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
  const catalog = fakeCatalog(PRODUCTS);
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

  it("keeps the over-budget plan when the store cannot list replacements for the product", async () => {
    const noReplacements: StoreCatalogPort = {
      ...catalog,
      findReplacements: () => Promise.reject(Object.assign(new Error("Product not found"), { name: "ProductNotFoundError" })),
    };
    const lines = await matcher.match("vasylkivska", [chickenDish]);
    const after = await new BasketService(noReplacements).cheapenOnce("vasylkivska", [chickenDish], lines, 90);
    expect(after).toBe(lines);
  });

  it("still propagates other catalog errors from the replacement lookup", async () => {
    const failing: StoreCatalogPort = { ...catalog, findReplacements: () => Promise.reject(new Error("boom")) };
    const lines = await matcher.match("vasylkivska", [chickenDish]);
    await expect(new BasketService(failing).cheapenOnce("vasylkivska", [chickenDish], lines, 90)).rejects.toThrow("boom");
  });

  it("makes exactly one attempt even when a second swap would fit the budget (AC-US-6.2-03)", async () => {
    const item = (id: string, category: string, matches: string[], price: number): FakeProduct => ({
      providerProductId: id, name: id, category, matches, packageSize: 500, packageUnit: "g", price, inStock: true,
    });
    const twoSwaps = fakeCatalog([
      item("a", "cat-a", ["борошно"], 100),
      item("a-cheap", "cat-a", [], 90),
      item("b", "cat-b", ["цукор"], 95),
      item("b-cheap", "cat-b", [], 10),
    ]);
    const dish = dishOf(500);
    dish.ingredients.push({ ingredientId: "i2", canonicalName: "цукор", amount: 500, unit: "g", optional: false });
    const lines = await new CatalogMatcher(twoSwaps).match("any", [dish]);

    // 195 -> one swap (a -> a-cheap) -> 185; a second swap (b -> b-cheap) would give 100 <= 150.
    const after = await new BasketService(twoSwaps).cheapenOnce("any", [dish], lines, 150);
    expect(after.filter((line) => line.replacementOf !== null)).toHaveLength(1);
    expect(BasketService.buildShoppingList([dish], after, 150).summary).toMatchObject({ totalPrice: 185, isOverBudget: true, overBudgetBy: 35 });
  });
});

describe("CatalogMatcher", () => {
  const matcher = new CatalogMatcher(fakeCatalog(PRODUCTS));

  it("prefers the package with the smallest leftover and skips out-of-stock products", async () => {
    const dish: PlannedDish = { ...dishOf(400), ingredients: [{ ingredientId: "c", canonicalName: "куряче філе", amount: 400, unit: "g", optional: false }] };
    const [matched] = await matcher.match("vasylkivska", [dish]);
    expect(matched).toMatchObject({ quantity: 1, product: { providerProductId: "mock-chicken-fillet-500", price: 99.9 } });
  });

  it("skips a product with an unusable package size instead of failing the whole plan", async () => {
    const broken = new CatalogMatcher(
      fakeCatalog([
        { providerProductId: "bad", name: "Брак", category: "x", matches: ["куряче філе"], packageSize: 0, packageUnit: "g", price: 1, inStock: true },
        { providerProductId: "ok", name: "Добрий", category: "x", matches: ["куряче філе"], packageSize: 500, packageUnit: "g", price: 50, inStock: true },
      ]),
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
