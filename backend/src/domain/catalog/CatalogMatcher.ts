// CatalogMatcher — matches canonical ingredient names to StoreCatalogPort products.
// Ranking follows docs/COOKBOOK_CONSTRAINTS.md section 3.3: smallest non-negative leftover first,
// then the lower price per base unit; out-of-stock products are skipped, not replaced here.

import type { IngredientQuery, ProductMatch, StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import type { MatchedLine, PlannedDish, PlannedIngredient, PlannedProduct } from "../planning/types.js";
import {
  calculateLeftover,
  calculatePackagesNeeded,
  IncompatibleUnitsError,
  InvalidProductDataError,
  normalizeToBaseUnit,
} from "./packages.js";

export function toPlannedProduct(match: ProductMatch): PlannedProduct {
  return {
    providerProductId: match.providerProductId,
    name: match.name,
    packageSize: match.packageSize,
    packageUnit: match.packageUnit,
    price: match.price,
    checkedAt: match.checkedAt,
  };
}

interface Candidate {
  match: ProductMatch;
  quantity: number;
  leftover: number;
  unitPrice: number;
}

function rank(ingredient: PlannedIngredient, matches: ProductMatch[]): Candidate[] {
  const candidates: Candidate[] = [];
  for (const match of matches) {
    if (!match.inStock) continue;
    try {
      const quantity = calculatePackagesNeeded(ingredient.amount, ingredient.unit, match.packageSize, match.packageUnit);
      candidates.push({
        match,
        quantity,
        leftover: calculateLeftover(ingredient.amount, ingredient.unit, match.packageSize, match.packageUnit, quantity),
        unitPrice: match.price / normalizeToBaseUnit(match.packageSize, match.packageUnit),
      });
    } catch (error) {
      // Product data with an incompatible unit is skipped, never silently converted.
      if (!(error instanceof IncompatibleUnitsError || error instanceof InvalidProductDataError)) throw error;
    }
  }
  return candidates.sort(
    (left, right) =>
      left.leftover - right.leftover ||
      left.unitPrice - right.unitPrice ||
      left.match.providerProductId.localeCompare(right.match.providerProductId),
  );
}

export class CatalogMatcher {
  constructor(private readonly catalog: StoreCatalogPort) {}

  async match(branchId: string, dishes: PlannedDish[]): Promise<MatchedLine[]> {
    const entries = dishes.flatMap((dish) =>
      dish.ingredients.map((ingredient) => ({ dishId: dish.dishId, ingredient })),
    );
    const queries: IngredientQuery[] = entries.map(({ ingredient }) => ({
      ingredientId: ingredient.ingredientId,
      canonicalName: ingredient.canonicalName,
      amount: ingredient.amount,
      unit: ingredient.unit,
    }));
    const found = await this.catalog.searchProducts(branchId, queries);

    return entries.map(({ dishId, ingredient }): MatchedLine => {
      const best = rank(
        ingredient,
        found.filter((match) => match.ingredientId === ingredient.ingredientId),
      )[0];
      return best
        ? { dishId, ingredientId: ingredient.ingredientId, product: toPlannedProduct(best.match), quantity: best.quantity, replacementOf: null }
        : { dishId, ingredientId: ingredient.ingredientId, product: null, quantity: 0, replacementOf: null };
    });
  }
}
