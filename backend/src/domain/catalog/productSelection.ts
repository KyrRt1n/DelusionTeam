// Product selection shared by matching, cheapening and replacement (US-6.1, US-6.2, US-6.3, US-5.5).
// A candidate is acceptable only when it is in stock, fits the ingredient's unit, does not match the
// user's exclusions and has no direct conflict with the user's allergens. Product details (nutrition and
// composition) are fetched lazily, best candidate first, and cached for one planning run.

import { hasDirectConflict } from "../allergens/allergenCheck.js";
import { matchesExclusion } from "../planning/exclusions.js";
import type { PlannedIngredient, PlannedProduct } from "../planning/types.js";
import { isProductNotFound, type ProductDetails, type ProductMatch, type StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import type { Allergen } from "../profile/types.js";
import {
  calculateLeftover,
  calculatePackagesNeeded,
  IncompatibleUnitsError,
  InvalidProductDataError,
  normalizeToBaseUnit,
} from "./packages.js";

export interface SelectionConstraints {
  allergens: readonly Allergen[];
  /** already normalized with normalizeExclusions */
  exclusions: readonly string[];
}

export type RankStrategy = "best_fit" | "cheapest";

export interface Candidate {
  match: ProductMatch;
  quantity: number;
  leftover: number;
  unitPrice: number;
  total: number;
}

export function toPlannedProduct(
  match: ProductMatch,
  details?: Pick<ProductDetails, "nutritionPer100g" | "composition"> & Partial<Pick<ProductDetails, "imageUrl">> | null,
): PlannedProduct {
  return {
    providerProductId: match.providerProductId,
    name: match.name,
    packageSize: match.packageSize,
    packageUnit: match.packageUnit,
    price: match.price,
    checkedAt: match.checkedAt,
    nutritionPer100g: details?.nutritionPer100g ?? null,
    composition: details?.composition ?? null,
    imageUrl: details?.imageUrl ?? null,
  };
}

/**
 * best_fit (COOKBOOK_CONSTRAINTS 3.3): smallest leftover, then lower price per base unit.
 * cheapest (replacements): lowest total for the needed packages, then smallest leftover.
 * Out-of-stock products and products with incompatible units are dropped, never converted.
 */
export function rankCandidates(ingredient: PlannedIngredient, matches: ProductMatch[], strategy: RankStrategy = "best_fit"): Candidate[] {
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const match of matches) {
    if (!match.inStock || seen.has(match.providerProductId)) continue;
    seen.add(match.providerProductId);
    try {
      const quantity = calculatePackagesNeeded(ingredient.amount, ingredient.unit, match.packageSize, match.packageUnit);
      candidates.push({
        match,
        quantity,
        leftover: calculateLeftover(ingredient.amount, ingredient.unit, match.packageSize, match.packageUnit, quantity),
        unitPrice: match.price / normalizeToBaseUnit(match.packageSize, match.packageUnit),
        total: Math.round(match.price * quantity * 100) / 100,
      });
    } catch (error) {
      if (!(error instanceof IncompatibleUnitsError || error instanceof InvalidProductDataError)) throw error;
    }
  }
  const byId = (left: Candidate, right: Candidate) => left.match.providerProductId.localeCompare(right.match.providerProductId);
  return candidates.sort(
    strategy === "cheapest"
      ? (left, right) => left.total - right.total || left.leftover - right.leftover || byId(left, right)
      : (left, right) => left.leftover - right.leftover || left.unitPrice - right.unitPrice || byId(left, right),
  );
}

export interface SelectedProduct {
  product: PlannedProduct;
  quantity: number;
}

/**
 * Fetches product details once per product id. A product without details degrades to "unknown" data;
 * any other failure (rate limit, expired token, timeout) propagates, so a weakened allergen check is
 * never silently produced by a provider outage.
 */
export class ProductDetailsCache {
  private readonly cache = new Map<string, Promise<ProductDetails | null>>();

  constructor(
    private readonly catalog: StoreCatalogPort,
    private readonly branchId: string,
  ) {}

  get(providerProductId: string): Promise<ProductDetails | null> {
    let entry = this.cache.get(providerProductId);
    if (!entry) {
      // Details only add nutrition and composition; without them the product is still a valid match,
      // its data is simply "unknown" (never invented).
      entry = this.catalog.getProductDetails(this.branchId, providerProductId).catch((error: unknown) => {
        if (isProductNotFound(error)) return null;
        this.cache.delete(providerProductId);
        throw error;
      });
      this.cache.set(providerProductId, entry);
    }
    return entry;
  }
}

/** Picks the first acceptable candidate in rank order, or null. */
export async function selectProduct(
  ingredient: PlannedIngredient,
  matches: ProductMatch[],
  constraints: SelectionConstraints,
  details: ProductDetailsCache,
  strategy: RankStrategy = "best_fit",
): Promise<SelectedProduct | null> {
  for (const candidate of rankCandidates(ingredient, matches, strategy)) {
    if (matchesExclusion(candidate.match.name, constraints.exclusions)) continue;
    const info = await details.get(candidate.match.providerProductId);
    const product = toPlannedProduct(candidate.match, info);
    if (hasDirectConflict(constraints.allergens, product)) continue;
    return { product, quantity: candidate.quantity };
  }
  return null;
}
