import { describe, expect, it } from "vitest";
import type { ProductDetails, ProductMatch, StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import { RequestCatalogCache } from "./RequestCatalogCache.js";
import { mapLimited } from "./mapLimited.js";

const notFound = () => Object.assign(new Error("not found"), { name: "ProductNotFoundError" });
const product: ProductMatch = {
  ingredientId: "i",
  providerProductId: "p",
  name: "Рис",
  packageSize: 500,
  packageUnit: "g",
  price: 40,
  inStock: true,
  checkedAt: "2026-12-03T10:00:00.000Z",
};
const details = { ...product } as ProductDetails;

function counting(overrides: Partial<StoreCatalogPort> = {}) {
  const calls = { details: 0, replacements: 0 };
  const catalog: StoreCatalogPort = {
    listBranches: async () => [],
    searchProducts: async () => [],
    getProductDetails: async () => { calls.details += 1; return details; },
    findReplacements: async () => { calls.replacements += 1; return [product]; },
    addItemsToCart: async () => Promise.reject(new Error("no")),
    getCart: async () => Promise.reject(new Error("no")),
    ...overrides,
  };
  return { catalog, calls };
}

describe("RequestCatalogCache", () => {
  it("asks the catalog once per product for details and replacements, even for concurrent calls", async () => {
    const { catalog, calls } = counting();
    const cache = new RequestCatalogCache(catalog);
    await Promise.all([cache.getProductDetails("b", "p"), cache.getProductDetails("b", "p")]);
    await cache.getProductDetails("b", "p");
    await cache.findReplacements("b", "p", "рис");
    await cache.findReplacements("b", "p", "рис");
    expect(calls).toEqual({ details: 1, replacements: 1 });
  });

  it("keys by branch and ingredient, so different questions are not mixed up", async () => {
    const { catalog, calls } = counting();
    const cache = new RequestCatalogCache(catalog);
    await cache.getProductDetails("b1", "p");
    await cache.getProductDetails("b2", "p");
    await cache.findReplacements("b1", "p", "рис");
    await cache.findReplacements("b1", "p", "гречка");
    expect(calls).toEqual({ details: 2, replacements: 2 });
  });

  it("keeps a 'not found' answer but retries after any other error", async () => {
    let detailCalls = 0;
    let replacementCalls = 0;
    const { catalog } = counting({
      getProductDetails: async () => { detailCalls += 1; throw notFound(); },
      findReplacements: async () => {
        replacementCalls += 1;
        if (replacementCalls === 1) throw new Error("timeout");
        return [product];
      },
    });
    const cache = new RequestCatalogCache(catalog);
    await expect(cache.getProductDetails("b", "p")).rejects.toMatchObject({ name: "ProductNotFoundError" });
    await expect(cache.getProductDetails("b", "p")).rejects.toMatchObject({ name: "ProductNotFoundError" });
    expect(detailCalls).toBe(1);
    await expect(cache.findReplacements("b", "p")).rejects.toThrow("timeout");
    await expect(cache.findReplacements("b", "p")).resolves.toEqual([product]);
    expect(replacementCalls).toBe(2);
  });
});

describe("mapLimited", () => {
  it("keeps the input order and never runs more than the limit at once", async () => {
    let running = 0;
    let peak = 0;
    const result = await mapLimited([30, 10, 20, 5, 15], 2, async (delay) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, delay));
      running -= 1;
      return delay * 2;
    });
    expect(result).toEqual([60, 20, 40, 10, 30]);
    expect(peak).toBe(2);
  });
});
