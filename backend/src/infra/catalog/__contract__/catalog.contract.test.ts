import { describe, expect, it } from "vitest";
import { MockCatalogAdapter } from "../MockCatalogAdapter.js";
import { ProductNotFoundError } from "../errors.js";
import type { StoreCatalogPort } from "../../../domain/ports/StoreCatalogPort.js";

describe("StoreCatalogPort Contract: MockCatalogAdapter", () => {
  const adapter: StoreCatalogPort = new MockCatalogAdapter();

  it("lists available branches", async () => {
    const branches = await adapter.listBranches({});
    expect(branches.length).toBeGreaterThan(0);
    const branch = branches[0];
    expect(branch).toBeDefined();
    if (!branch) throw new Error("Branch should be defined");
    expect(branch).toHaveProperty("branchId");
    expect(branch).toHaveProperty("displayName");
    expect(branch).toHaveProperty("cityOrDistrict");
    expect(Array.isArray(branch.deliveryTypes)).toBe(true);
  });

  it("filters branches by location query", async () => {
    const branches = await adapter.listBranches({ cityOrDistrict: "Поділ" });
    expect(branches.length).toBeGreaterThan(0);
    const branch = branches[0];
    expect(branch).toBeDefined();
    if (!branch) throw new Error("Branch should be defined");
    expect(branch.displayName).toContain("Спаська");
  });

  it("searches products matching ingredients", async () => {
    const matches = await adapter.searchProducts("branch-kyiv-1", [
      {
        ingredientId: "ing-1",
        canonicalName: "куряче",
        amount: 500,
        unit: "g",
      },
    ]);

    expect(matches.length).toBe(1);
    const match = matches[0];
    expect(match).toBeDefined();
    if (!match) throw new Error("Match should be defined");
    expect(match.ingredientId).toBe("ing-1");
    expect(match.price).toBeGreaterThan(0);
    expect(match.inStock).toBe(true);
    expect(match.checkedAt).toBeDefined();
  });

  it("retrieves product details including nutrition", async () => {
    const details = await adapter.getProductDetails("branch-kyiv-1", "prod-chicken-500g");
    expect(details.providerProductId).toBe("prod-chicken-500g");
    expect(details.name).toContain("куряче");
    expect(details.nutritionPer100g).not.toBeNull();
    expect(details.nutritionPer100g?.proteinG).toBeGreaterThan(0);
  });

  it("throws ProductNotFoundError for non-existent product", async () => {
    await expect(
      adapter.getProductDetails("branch-kyiv-1", "non-existent-product-id"),
    ).rejects.toThrow(ProductNotFoundError);
  });

  it("finds replacements for product", async () => {
    const replacements = await adapter.findReplacements("branch-kyiv-1", "prod-chicken-500g");
    expect(Array.isArray(replacements)).toBe(true);
    expect(replacements.length).toBeGreaterThan(0);
    const replacement = replacements[0];
    expect(replacement).toBeDefined();
    if (!replacement) throw new Error("Replacement should be defined");
    expect(replacement.providerProductId).toBe("prod-chicken-mince-500g");
  });

  it("adds items to cart with explicit confirmation and calculates total", async () => {
    const cart = await adapter.addItemsToCart(
      "branch-kyiv-1",
      null,
      [{ providerProductId: "prod-chicken-500g", quantity: 2 }],
      true,
    );

    expect(cart.cartId).toBeDefined();
    expect(cart.items.length).toBe(1);
    const item = cart.items[0];
    expect(item).toBeDefined();
    if (!item) throw new Error("Item should be defined");
    expect(item.quantity).toBe(2);
    expect(cart.totalPrice).toBe(191.0);
    expect(cart.confirmedAt).toBeDefined();

    // Verify getting the cart back
    const fetchedCart = await adapter.getCart("branch-kyiv-1", cart.cartId);
    expect(fetchedCart.cartId).toBe(cart.cartId);
    expect(fetchedCart.totalPrice).toBe(191.0);
  });
});
