// MockCatalogAdapter — implementation of StoreCatalogPort over a local in-code catalog.
// Used for tests and demos when CATALOG_PROVIDER=mock.
// Writing to a cart is Post-MVP (needs a user-confirmed Safe-Write flow), so it stays unimplemented.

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

export class MockCatalogAdapter implements StoreCatalogPort {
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

  addItemsToCart(_branchId: string, _cartId: string | null, _items: CartItem[], _requiresConfirmation: true): Promise<CartResult> {
    return Promise.reject(new Error("MockCatalogAdapter: cart writes are Post-MVP"));
  }

  getCart(_branchId: string, _cartId: string): Promise<CartResult> {
    return Promise.reject(new Error("MockCatalogAdapter: carts are Post-MVP"));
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
