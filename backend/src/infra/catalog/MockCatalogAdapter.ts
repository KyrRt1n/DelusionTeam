// MockCatalogAdapter — implementation of StoreCatalogPort over a local in-code catalog.
// Used for tests and demos when CATALOG_PROVIDER=mock.
// Its cart is a demo cart kept in memory: it shows the Safe-Write flow without touching a real store.

import { randomUUID } from "node:crypto";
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
import { baseUnitOf, normalizeToBaseUnit } from "../../domain/catalog/packages.js";
import type { CatalogIngredient } from "../../domain/planning/RecipeGenerator.js";
import { ProductNotFoundError } from "./errors.js";
import { MOCK_BRANCHES, MOCK_PRODUCTS, type MockProduct } from "./mockCatalogData.js";

const MAX_DEMO_CARTS = 500;

export class MockCatalogAdapter implements StoreCatalogPort {
  private readonly carts = new Map<string, CartResult>();

  constructor(
    private readonly products: readonly MockProduct[] = MOCK_PRODUCTS,
    private readonly branches: readonly Branch[] = MOCK_BRANCHES,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** branchId: exact; cityOrDistrict: substring of the district; addressText: substring of name or district. */
  async listBranches(query: LocationQuery): Promise<Branch[]> {
    const lower = (value: string | undefined) => value?.trim().toLocaleLowerCase("uk") || undefined;
    const city = lower(query.cityOrDistrict);
    const text = lower(query.addressText);
    return this.branches.filter((branch) => {
      const district = branch.cityOrDistrict.toLocaleLowerCase("uk");
      const name = branch.displayName.toLocaleLowerCase("uk");
      return (
        (query.branchId === undefined || branch.branchId === query.branchId) &&
        (!city || district.includes(city)) &&
        (!text || name.includes(text) || district.includes(text))
      );
    });
  }

  async searchProducts(branchId: string, items: IngredientQuery[]): Promise<ProductMatch[]> {
    this.assertBranch(branchId);
    return items.flatMap((item) =>
      this.products
        .filter((product) => product.matches.includes(item.canonicalName) && this.isSold(product, branchId))
        .map((product) => this.toMatch(product, item.ingredientId)),
    );
  }

  hasBranch(branchId: string): boolean {
    return this.branches.some((branch) => branch.branchId === branchId);
  }

  recipeVocabulary(branchId: string): CatalogIngredient[] {
    this.assertBranch(branchId);
    return this.buildVocabulary((product) => this.isSold(product, branchId));
  }

  /** Branch-independent vocabulary for external catalogs (e.g. Silpo) when generating drafts. */
  defaultRecipeVocabulary(): CatalogIngredient[] {
    return this.buildVocabulary(() => true);
  }

  private buildVocabulary(includeProduct: (product: MockProduct) => boolean): CatalogIngredient[] {
    const entries = new Map<string, CatalogIngredient>();
    for (const product of this.products) {
      if (!product.inStock || !includeProduct(product)) continue;
      const unit = baseUnitOf(product.packageUnit);
      for (const canonicalName of product.matches) {
        const key = JSON.stringify([canonicalName, unit]);
        const ingredient = entries.get(key) ?? { canonicalName, unit, packages: [] };
        ingredient.packages.push({ size: normalizeToBaseUnit(product.packageSize, product.packageUnit), price: product.price });
        entries.set(key, ingredient);
      }
    }
    return [...entries.values()];
  }

  async getProductDetails(branchId: string, providerProductId: string): Promise<ProductDetails> {
    this.assertBranch(branchId);
    const product = this.products.find((candidate) => candidate.providerProductId === providerProductId);
    if (!product || !this.isSold(product, branchId)) throw new ProductNotFoundError(providerProductId);
    return {
      ...this.toMatch(product, ""),
      nutritionPer100g: product.nutritionPer100g ? { ...product.nutritionPer100g } : null,
      composition: product.composition,
      // The demo catalog has no photos, shop pages, discounts or stock counts: never invented.
      imageUrl: null,
      productUrl: null,
      oldPrice: null,
      stock: null,
    };
  }

  /** Cheaper-first, in-stock products of the same category. `ingredientId` is "" — the caller owns it. */
  async findReplacements(branchId: string, providerProductId: string): Promise<ProductMatch[]> {
    this.assertBranch(branchId);
    const original = this.products.find((candidate) => candidate.providerProductId === providerProductId);
    if (!original) throw new ProductNotFoundError(providerProductId);
    return this.products
      .filter(
        (product) =>
          product.category === original.category &&
          product.providerProductId !== providerProductId &&
          product.inStock &&
          this.isSold(product, branchId),
      )
      .sort((left, right) => left.price - right.price)
      .map((product) => this.toMatch(product, ""));
  }

  /** Demo cart: prices are re-read from the catalog; unsold or out-of-stock products are skipped with a warning. */
  async addItemsToCart(branchId: string, cartId: string | null, items: CartItem[], requiresConfirmation: true): Promise<CartResult> {
    // Defense in depth: the type already demands `true`, untyped callers are refused as well.
    if (requiresConfirmation !== true) throw new Error("MockCatalogAdapter: a cart write needs the user's confirmation");
    this.assertBranch(branchId);
    const existing = cartId ? this.carts.get(cartId) : undefined;
    const lines = new Map((existing?.items ?? []).map((item) => [item.providerProductId, { ...item }]));
    const warnings: string[] = [];
    for (const item of items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) throw new Error("MockCatalogAdapter: cart quantity must be a positive integer");
      const product = this.products.find((candidate) => candidate.providerProductId === item.providerProductId);
      if (!product) throw new ProductNotFoundError(item.providerProductId);
      if (!this.isSold(product, branchId) || !product.inStock) {
        warnings.push(`Немає в наявності: ${product.name}`);
        continue;
      }
      const current = lines.get(product.providerProductId);
      lines.set(product.providerProductId, {
        providerProductId: product.providerProductId,
        quantity: (current?.quantity ?? 0) + item.quantity,
        priceAtConfirmation: product.price,
      });
    }
    const cartItems = [...lines.values()];
    const cents = cartItems.reduce((sum, item) => sum + Math.round(item.priceAtConfirmation * 100) * item.quantity, 0);
    const result: CartResult = {
      cartId: existing?.cartId ?? `demo-cart-${randomUUID()}`,
      items: cartItems,
      totalPrice: cents / 100,
      warnings,
      confirmedAt: this.now().toISOString(),
    };
    this.carts.set(result.cartId, result);
    // A demo cart lives in memory: keep only the latest ones.
    if (this.carts.size > MAX_DEMO_CARTS) this.carts.delete(this.carts.keys().next().value as string);
    return result;
  }

  async getCart(branchId: string, cartId: string): Promise<CartResult> {
    this.assertBranch(branchId);
    const cart = this.carts.get(cartId);
    if (!cart) throw new ProductNotFoundError(cartId);
    return cart;
  }

  private assertBranch(branchId: string): void {
    if (!this.branches.some((branch) => branch.branchId === branchId)) {
      throw new Error(`Unknown branch: ${branchId}`);
    }
  }

  private isSold(product: MockProduct, branchId: string): boolean {
    return !(product.unavailableAtBranches ?? []).includes(branchId);
  }

  private toMatch(product: MockProduct, ingredientId: string): ProductMatch {
    return {
      ingredientId,
      providerProductId: product.providerProductId,
      name: product.name,
      packageSize: product.packageSize,
      packageUnit: product.packageUnit,
      price: product.price,
      inStock: product.inStock,
      checkedAt: this.now().toISOString(),
    };
  }
}
