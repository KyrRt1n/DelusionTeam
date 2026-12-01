// Contract tests for StoreCatalogPort. Every adapter must pass the same suite: the mock adapter and the
// Silpo MCP adapter (on responses recorded during the spike, so the suite needs no network or token).

import { describe, expect, it } from "vitest";
import type { StoreCatalogPort } from "../../../domain/ports/StoreCatalogPort.js";
import { ProductNotFoundError } from "../errors.js";
import { MockCatalogAdapter } from "../MockCatalogAdapter.js";
import { SilpoMcpAdapter, toProviderProductId } from "../SilpoMcpAdapter.js";
import { FixtureSilpoCaller, SILPO_CHICKEN, SILPO_FIXTURE_BRANCH } from "../__fixtures__/silpo/fixtureCaller.js";

function runCatalogPortContract(name: string, create: () => StoreCatalogPort, knownBranch: string, knownProduct: string): void {
  describe(`StoreCatalogPort contract: ${name}`, () => {
    it("lists branches with the documented shape and filters by branch id", async () => {
      const all = await create().listBranches({});
      expect(all.length).toBeGreaterThan(0);
      for (const branch of all) {
        const { location, ...rest } = branch;
        expect(rest).toEqual({
          branchId: expect.any(String),
          displayName: expect.any(String),
          cityOrDistrict: expect.any(String),
          deliveryTypes: expect.any(Array),
        });
        if (location) {
          expect(Math.abs(location.latitude)).toBeLessThanOrEqual(90);
          expect(Math.abs(location.longitude)).toBeLessThanOrEqual(180);
        }
      }
      expect(await create().listBranches({ branchId: knownBranch })).toHaveLength(1);
      expect(await create().listBranches({ branchId: "no-such-branch" })).toEqual([]);
    });

    it("returns product matches tagged with the requesting ingredient id", async () => {
      const matches = await create().searchProducts(knownBranch, [
        { ingredientId: "ing-1", canonicalName: "куряче філе", amount: 400, unit: "g" },
        { ingredientId: "ing-2", canonicalName: "неіснуючий інгредієнт", amount: 1, unit: "pcs" },
      ]);
      expect(matches.length).toBeGreaterThan(0);
      for (const match of matches) {
        expect(match.ingredientId).toBe("ing-1");
        expect(match.packageSize).toBeGreaterThan(0);
        expect(match.price).toBeGreaterThanOrEqual(0);
        expect(Number.isNaN(Date.parse(match.checkedAt))).toBe(false);
      }
    });

    it("returns replacement candidates with the documented shape, never the product itself", async () => {
      const replacements = await create().findReplacements(knownBranch, knownProduct);
      expect(replacements.length).toBeGreaterThan(0);
      for (const product of replacements) {
        expect(product.providerProductId).not.toBe(knownProduct);
        expect(product.packageSize).toBeGreaterThan(0);
        expect(typeof product.inStock).toBe("boolean");
      }
    });

    it("returns product details with nutrition and composition that are either real values or null", async () => {
      const details = await create().getProductDetails(knownBranch, knownProduct);
      expect(details.providerProductId).toBe(knownProduct);
      if (details.nutritionPer100g) {
        for (const value of Object.values(details.nutritionPer100g)) expect(value).toBeGreaterThanOrEqual(0);
      }
      expect(details.composition === null || typeof details.composition === "string").toBe(true);
      expect(details.imageUrl === null || details.imageUrl.startsWith("https://")).toBe(true);
      expect(details.productUrl === null || details.productUrl.startsWith("https://")).toBe(true);
      expect(details.oldPrice === null || details.oldPrice > details.price).toBe(true);
      if (details.stock) expect(details.stock.amount).toBeGreaterThanOrEqual(0);
    });

    it("throws ProductNotFoundError for an unknown product", async () => {
      await expect(create().getProductDetails(knownBranch, "nope")).rejects.toBeInstanceOf(ProductNotFoundError);
      await expect(create().findReplacements(knownBranch, "nope")).rejects.toBeInstanceOf(ProductNotFoundError);
    });

    it("writes to a cart only with the explicit confirmation, or refuses as unsupported (Safe-Write)", async () => {
      const port = create();
      // An untyped caller without `true` is always refused.
      await expect(port.addItemsToCart(knownBranch, null, [{ providerProductId: knownProduct, quantity: 1 }], false as unknown as true)).rejects.toThrow();
      try {
        const cart = await port.addItemsToCart(knownBranch, null, [{ providerProductId: knownProduct, quantity: 1 }], true);
        expect(cart.items).toEqual([expect.objectContaining({ providerProductId: knownProduct, quantity: 1 })]);
        expect(await port.getCart(knownBranch, cart.cartId)).toEqual(cart);
      } catch (error) {
        expect((error as Error).name).toBe("CartWriteUnsupportedError");
      }
    });
  });
}

runCatalogPortContract("MockCatalogAdapter", () => new MockCatalogAdapter(), "vasylkivska", "mock-chicken-fillet-500");
runCatalogPortContract(
  "SilpoMcpAdapter (recorded responses)",
  () => new SilpoMcpAdapter(new FixtureSilpoCaller(), () => new Date("2026-11-21T05:00:00.000Z")),
  SILPO_FIXTURE_BRANCH,
  toProviderProductId(SILPO_CHICKEN),
);

describe("MockCatalogAdapter specifics", () => {
  it("returns in-stock replacements of the same category, cheapest first", async () => {
    const replacements = await new MockCatalogAdapter().findReplacements("vasylkivska", "mock-chicken-fillet-500");
    expect(replacements.every((product) => product.inStock)).toBe(true);
    const prices = replacements.map((product) => product.price);
    expect(prices).toEqual([...prices].sort((left, right) => left - right));
  });

  it("filters branches by street or district text", async () => {
    const adapter = new MockCatalogAdapter();
    expect((await adapter.listBranches({ addressText: "Сагайдачного" })).map((branch) => branch.branchId)).toEqual(["sahaidachnoho"]);
    expect((await adapter.listBranches({ cityOrDistrict: "печерський" })).map((branch) => branch.branchId)).toEqual(["antonovycha"]);
  });

  it("returns label nutrition and composition, or null when the store has none", async () => {
    const adapter = new MockCatalogAdapter();
    expect((await adapter.getProductDetails("vasylkivska", "mock-chicken-fillet-500")).nutritionPer100g).toEqual({ kcal: 110, proteinG: 23.1, fatG: 1.9, carbsG: 0 });
    const herbs = await adapter.getProductDetails("vasylkivska", "mock-herbs-50");
    expect(herbs.nutritionPer100g).toBeNull();
    expect(herbs.composition).toBeNull();
  });
});
