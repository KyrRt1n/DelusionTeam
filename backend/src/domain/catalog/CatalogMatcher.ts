// CatalogMatcher — matches canonical ingredient names to StoreCatalogPort products.
// Ranking follows docs/COOKBOOK_CONSTRAINTS.md section 3.3 (smallest leftover, then price per base unit).
// Products that are out of stock, excluded by the user or in direct conflict with the user's allergens
// are never chosen. When no found product is acceptable, the matcher asks the catalog for replacements
// of the found products and marks the chosen one as a substitution (AC-US-6.3-01); when nothing fits,
// the ingredient stays explicitly unmatched (AC-US-6.3-03).

import { isProductNotFound, type IngredientQuery, type ProductMatch, type StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import type { MatchedLine, PlannedDish } from "../planning/types.js";
import { CATALOG_CONCURRENCY, mapLimited } from "./mapLimited.js";
import { ProductDetailsCache, rankCandidates, selectProduct, type SelectionConstraints } from "./productSelection.js";

export { toPlannedProduct } from "./productSelection.js";

const NO_CONSTRAINTS: SelectionConstraints = { allergens: [], exclusions: [] };

export class CatalogMatcher {
  constructor(private readonly catalog: StoreCatalogPort) {}

  async match(branchId: string, dishes: PlannedDish[], constraints: SelectionConstraints = NO_CONSTRAINTS): Promise<MatchedLine[]> {
    const entries = dishes.flatMap((dish) => dish.ingredients.map((ingredient) => ({ dishId: dish.dishId, ingredient })));
    const queries: IngredientQuery[] = entries.map(({ ingredient }) => ({
      ingredientId: ingredient.ingredientId,
      canonicalName: ingredient.canonicalName,
      amount: ingredient.amount,
      unit: ingredient.unit,
    }));
    const found = await this.catalog.searchProducts(branchId, queries);
    const details = new ProductDetailsCache(this.catalog, branchId);

    return mapLimited(entries, CATALOG_CONCURRENCY, async ({ dishId, ingredient }): Promise<MatchedLine> => {
        const own = found.filter((match) => match.ingredientId === ingredient.ingredientId);
        const direct = await selectProduct(ingredient, own, constraints, details);
        if (direct) {
          return { dishId, ingredientId: ingredient.ingredientId, product: direct.product, quantity: direct.quantity, replacementOf: null };
        }

        // Automatic substitution: replacements of the best-fitting found product first (in stock or not).
        const originals = [...rankCandidates(ingredient, own.map((match) => ({ ...match, inStock: true }))).map((candidate) => candidate.match)];
        for (const original of originals) {
          let replacements: ProductMatch[];
          try {
            replacements = await this.catalog.findReplacements(branchId, original.providerProductId, ingredient.canonicalName);
          } catch (error) {
            // A product without an offer at this branch has no alternatives: try the next one (AC-US-6.3-03).
            if (isProductNotFound(error)) continue;
            throw error;
          }
          const chosen = await selectProduct(ingredient, replacements, constraints, details, "cheapest");
          if (chosen) {
            return {
              dishId,
              ingredientId: ingredient.ingredientId,
              product: chosen.product,
              quantity: chosen.quantity,
              replacementOf: original.providerProductId,
            };
          }
        }
        return { dishId, ingredientId: ingredient.ingredientId, product: null, quantity: 0, replacementOf: null };
    });
  }
}
