// MockCatalogAdapter — implementation of StoreCatalogPort over a local in-memory catalog.
// Used for tests, offline mode, and demos when CATALOG_PROVIDER=mock.

import type {
  Branch,
  CartItem,
  CartResult,
  IngredientQuery,
  LocationQuery,
  ProductDetails,
  ProductMatch,
  StoreCatalogPort,
} from "../../domain/ports/StoreCatalogPort.js";
import { ProductNotFoundError } from "./errors.js";
import { MOCK_BRANCHES, MOCK_PRODUCTS, MOCK_REPLACEMENTS } from "./mockData.js";

export class MockCatalogAdapter implements StoreCatalogPort {
  private carts = new Map<string, CartResult>();

  async listBranches(query: LocationQuery): Promise<Branch[]> {
    if (query.branchId) {
      return MOCK_BRANCHES.filter((b) => b.branchId === query.branchId);
    }
    if (query.cityOrDistrict) {
      const q = query.cityOrDistrict.toLowerCase();
      return MOCK_BRANCHES.filter((b) =>
        b.cityOrDistrict.toLowerCase().includes(q) || b.displayName.toLowerCase().includes(q)
      );
    }
    return [...MOCK_BRANCHES];
  }

  async searchProducts(
    _branchId: string,
    items: IngredientQuery[],
  ): Promise<ProductMatch[]> {
    const matches: ProductMatch[] = [];

    for (const item of items) {
      const q = item.canonicalName.toLowerCase();
      // Match by canonicalName substring or ingredientId
      const found = MOCK_PRODUCTS.find(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.ingredientId.toLowerCase().includes(item.ingredientId.toLowerCase())
      );

      if (found) {
        matches.push({
          ingredientId: item.ingredientId,
          providerProductId: found.providerProductId,
          name: found.name,
          packageSize: found.packageSize,
          packageUnit: found.packageUnit,
          price: found.price,
          inStock: found.inStock,
          checkedAt: new Date().toISOString(),
        });
      }
    }

    return matches;
  }

  async getProductDetails(
    _branchId: string,
    providerProductId: string,
  ): Promise<ProductDetails> {
    const product = MOCK_PRODUCTS.find((p) => p.providerProductId === providerProductId);
    if (!product) {
      throw new ProductNotFoundError(providerProductId);
    }
    return {
      ...product,
      checkedAt: new Date().toISOString(),
    };
  }

  async findReplacements(
    _branchId: string,
    providerProductId: string,
  ): Promise<ProductMatch[]> {
    const replacements = MOCK_REPLACEMENTS[providerProductId] ?? [];
    return replacements.map((r) => ({
      ...r,
      checkedAt: new Date().toISOString(),
    }));
  }

  async addItemsToCart(
    _branchId: string,
    cartId: string | null,
    items: CartItem[],
    requiresConfirmation: true,
  ): Promise<CartResult> {
    if (requiresConfirmation !== true) {
      throw new Error("Explicit user confirmation is strictly required to modify cart");
    }

    const id = cartId ?? `mock-cart-${Date.now()}`;
    let totalPrice = 0;
    const cartItems: CartResult["items"] = [];

    for (const item of items) {
      const prod = MOCK_PRODUCTS.find((p) => p.providerProductId === item.providerProductId);
      const price = prod?.price ?? 0;
      totalPrice += price * item.quantity;
      cartItems.push({
        providerProductId: item.providerProductId,
        quantity: item.quantity,
        priceAtConfirmation: price,
      });
    }

    const result: CartResult = {
      cartId: id,
      items: cartItems,
      totalPrice: Math.round(totalPrice * 100) / 100,
      warnings: [],
      confirmedAt: new Date().toISOString(),
    };

    this.carts.set(id, result);
    return result;
  }

  async getCart(_branchId: string, cartId: string): Promise<CartResult> {
    const cart = this.carts.get(cartId);
    if (!cart) {
      return {
        cartId,
        items: [],
        totalPrice: 0,
        warnings: ["Cart not found or expired"],
        confirmedAt: new Date().toISOString(),
      };
    }
    return cart;
  }
}
