// StoreCatalogPort — the single contract for SilpoMcpAdapter and MockCatalogAdapter.
// The domain layer depends ONLY on this interface, never on a concrete implementation.

export interface LocationQuery {
  addressText?: string;
  cityOrDistrict?: string;
  branchId?: string;
}

export type DeliveryType = "pickup" | "courier" | "express";

export interface Branch {
  branchId: string;
  displayName: string;
  cityOrDistrict: string;
  deliveryTypes: DeliveryType[];
  /** store coordinates when the provider reports them; used only to pick central stores, never exposed */
  location?: { latitude: number; longitude: number };
}

export type Unit = "g" | "kg" | "ml" | "l" | "pcs";

export interface IngredientQuery {
  /** local id of the ingredient inside the MealPlan, not providerProductId */
  ingredientId: string;
  canonicalName: string;
  amount: number;
  unit: Unit;
}

export interface ProductMatch {
  ingredientId: string;
  providerProductId: string;
  name: string;
  packageSize: number;
  packageUnit: Unit;
  /** in hryvnia, at least 2 decimal places in the provider's source data */
  price: number;
  inStock: boolean;
  /** ISO-8601 */
  checkedAt: string;
}

export interface NutritionInfo {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

/** Units left at the branch: pieces for packaged goods, kilograms for weighted ones. */
export interface StockLevel {
  amount: number;
  unit: "pcs" | "kg";
}

export interface ProductDetails extends ProductMatch {
  nutritionPer100g: NutritionInfo | null;
  composition: string | null;
  /** https photo of the product from the provider; null when the provider has none */
  imageUrl: string | null;
  /** product page in the provider's shop; null when unknown */
  productUrl: string | null;
  /** price of ONE package before a discount; null when there is no discount */
  oldPrice: number | null;
  /** remaining stock at the branch; null when the provider does not report it */
  stock: StockLevel | null;
}

export interface CartItem {
  providerProductId: string;
  quantity: number;
}

export interface CartResult {
  cartId: string;
  items: Array<{
    providerProductId: string;
    quantity: number;
    priceAtConfirmation: number;
  }>;
  totalPrice: number;
  warnings: string[];
  /** ISO-8601 */
  confirmedAt: string;
}

export interface StoreCatalogPort {
  listBranches(query: LocationQuery): Promise<Branch[]>;

  searchProducts(
    branchId: string,
    items: IngredientQuery[],
  ): Promise<ProductMatch[]>;

  getProductDetails(
    branchId: string,
    providerProductId: string,
  ): Promise<ProductDetails>;

  /**
   * forIngredient — canonical name of the ingredient the replacement is for; a provider with fuzzy
   * "similar products" (Silpo) uses it to drop unrelated items. Optional: callers that know it pass it.
   */
  findReplacements(
    branchId: string,
    providerProductId: string,
    forIngredient?: string,
  ): Promise<ProductMatch[]>;

  /**
   * requiresConfirmation has NO default value — the calling code must
   * explicitly pass true only after a confirmation screen shown to the user.
   */
  addItemsToCart(
    branchId: string,
    cartId: string | null,
    items: CartItem[],
    requiresConfirmation: true,
  ): Promise<CartResult>;

  getCart(branchId: string, cartId: string): Promise<CartResult>;
}

/**
 * Adapters throw an error named "ProductNotFoundError" (infra/catalog/errors.ts) for a product the store
 * does not know or does not offer at the branch. The domain recognizes it by name so it never imports infra.
 */
export function isProductNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === "ProductNotFoundError";
}
