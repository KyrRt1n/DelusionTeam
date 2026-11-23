import { describe, expect, it } from "vitest";
import type { PlannedDish } from "../planning/types.js";
import type { ProductMatch, StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import { CatalogMatcher } from "./CatalogMatcher.js";

const notFound = () => Object.assign(new Error("not found"), { name: "ProductNotFoundError" });
const dish: PlannedDish = {
  dishId: "d",
  title: "Страва",
  mealSlot: "dinner",
  requiredAppliances: [],
  minutes: 10,
  ingredients: [{ ingredientId: "i", canonicalName: "рис", amount: 200, unit: "g", optional: false }],
  steps: [],
  containsAllergens: [],
};
const offer = (id: string, inStock: boolean): ProductMatch => ({
  ingredientId: "i",
  providerProductId: id,
  name: id,
  packageSize: 500,
  packageUnit: "g",
  price: 40,
  inStock,
  checkedAt: "2026-11-23T10:00:00.000Z",
});
const catalog = (overrides: Partial<StoreCatalogPort>): StoreCatalogPort => ({
  listBranches: async () => [],
  searchProducts: async () => [offer("no-offer", false)],
  getProductDetails: async () => Promise.reject(notFound()),
  findReplacements: async () => Promise.reject(notFound()),
  addItemsToCart: async () => Promise.reject(new Error("no")),
  getCart: async () => Promise.reject(new Error("no")),
  ...overrides,
});

describe("CatalogMatcher (review regressions)", () => {
  it("AC-US-6.3-03: a product without an offer leaves the ingredient unmatched instead of failing the plan", async () => {
    const [line] = await new CatalogMatcher(catalog({})).match("b", [dish]);
    expect(line).toMatchObject({ ingredientId: "i", product: null, quantity: 0, replacementOf: null });
  });

  it("propagates provider outages from product details instead of weakening the allergen check", async () => {
    const outage = Object.assign(new Error("rate limited"), { name: "RateLimitedError" });
    const failing = catalog({ searchProducts: async () => [offer("rice", true)], getProductDetails: async () => Promise.reject(outage) });
    await expect(new CatalogMatcher(failing).match("b", [dish], { allergens: ["gluten"], exclusions: [] })).rejects.toBe(outage);
  });
});
