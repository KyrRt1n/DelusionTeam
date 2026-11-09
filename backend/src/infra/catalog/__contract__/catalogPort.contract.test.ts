// Contract tests for StoreCatalogPort. Every adapter must pass the same suite; today only the mock
// adapter is implemented (SilpoMcpAdapter is a stub and joins this list when it gets a real body).

import { describe, expect, it } from "vitest";
import type { StoreCatalogPort } from "../../../domain/ports/StoreCatalogPort.js";
import { ProductNotFoundError } from "../errors.js";
import { MockCatalogAdapter } from "../MockCatalogAdapter.js";

function runCatalogPortContract(name: string, create: () => StoreCatalogPort, knownBranch: string): void {
  describe(`StoreCatalogPort contract: ${name}`, () => {
    it("lists branches with the documented shape and filters by branch id", async () => {
      const all = await create().listBranches({});
      expect(all.length).toBeGreaterThan(0);
      for (const branch of all) {
        expect(branch).toEqual({
          branchId: expect.any(String),
          displayName: expect.any(String),
          cityOrDistrict: expect.any(String),
          deliveryTypes: expect.any(Array),
        });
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

    it("returns in-stock replacements of the same kind, cheapest first, never the product itself", async () => {
      const replacements = await create().findReplacements(knownBranch, "mock-chicken-fillet-500");
      expect(replacements.length).toBeGreaterThan(0);
      expect(replacements.every((product) => product.inStock && product.providerProductId !== "mock-chicken-fillet-500")).toBe(true);
      const prices = replacements.map((product) => product.price);
      expect(prices).toEqual([...prices].sort((left, right) => left - right));
    });

    it("throws ProductNotFoundError for an unknown product", async () => {
      await expect(create().getProductDetails(knownBranch, "nope")).rejects.toBeInstanceOf(ProductNotFoundError);
      await expect(create().findReplacements(knownBranch, "nope")).rejects.toBeInstanceOf(ProductNotFoundError);
    });

    it("never writes to a cart in this version (Safe-Write is Post-MVP)", async () => {
      await expect(create().addItemsToCart(knownBranch, null, [{ providerProductId: "mock-eggs-10", quantity: 1 }], true)).rejects.toThrow();
    });
  });
}

runCatalogPortContract("MockCatalogAdapter", () => new MockCatalogAdapter(), "vasylkivska");
