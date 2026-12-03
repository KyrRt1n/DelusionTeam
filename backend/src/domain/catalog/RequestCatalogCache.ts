// RequestCatalogCache — StoreCatalogPort decorator that remembers product details and replacements for
// the duration of one request. Building a menu tries many dish pairs, and every over-budget pair asks the
// catalog for replacements of its most expensive product and for the details of each candidate. Pairs
// share products, so without a shared cache the same network calls (Silpo MCP) repeat many times.
// "Not found" is a stable answer and stays cached; any other error is dropped so a later call can retry.
// One instance per request: prices and stock must not outlive it.

import {
  isProductNotFound,
  type Branch,
  type CartItem,
  type CartResult,
  type IngredientQuery,
  type LocationQuery,
  type ProductDetails,
  type ProductMatch,
  type StoreCatalogPort,
} from "../ports/StoreCatalogPort.js";

export class RequestCatalogCache implements StoreCatalogPort {
  private readonly details = new Map<string, Promise<ProductDetails>>();
  private readonly replacements = new Map<string, Promise<ProductMatch[]>>();

  constructor(private readonly catalog: StoreCatalogPort) {}

  listBranches(query: LocationQuery): Promise<Branch[]> {
    return this.catalog.listBranches(query);
  }

  searchProducts(branchId: string, items: IngredientQuery[]): Promise<ProductMatch[]> {
    return this.catalog.searchProducts(branchId, items);
  }

  getProductDetails(branchId: string, providerProductId: string): Promise<ProductDetails> {
    return this.remember(this.details, JSON.stringify([branchId, providerProductId]), () =>
      this.catalog.getProductDetails(branchId, providerProductId));
  }

  findReplacements(branchId: string, providerProductId: string, forIngredient?: string): Promise<ProductMatch[]> {
    return this.remember(this.replacements, JSON.stringify([branchId, providerProductId, forIngredient ?? null]), () =>
      this.catalog.findReplacements(branchId, providerProductId, forIngredient));
  }

  addItemsToCart(branchId: string, cartId: string | null, items: CartItem[], requiresConfirmation: true): Promise<CartResult> {
    return this.catalog.addItemsToCart(branchId, cartId, items, requiresConfirmation);
  }

  getCart(branchId: string, cartId: string): Promise<CartResult> {
    return this.catalog.getCart(branchId, cartId);
  }

  private remember<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
    const cached = cache.get(key);
    if (cached) return cached;
    const entry = load();
    cache.set(key, entry);
    entry.catch((error: unknown) => {
      if (!isProductNotFound(error)) cache.delete(key);
    });
    return entry;
  }
}
