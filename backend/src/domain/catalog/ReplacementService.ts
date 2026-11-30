// ReplacementService — manual "find a replacement" for one ingredient of a saved plan (US-6.3).
// The replacement is re-checked against the plan's exclusions and allergens (AC-US-6.3-02); when no
// acceptable product exists the plan is left untouched and the caller reports it (AC-US-6.3-03).

import { normalizeExclusions } from "../planning/exclusions.js";
import type { MatchedLine, StoredMealPlan } from "../planning/types.js";
import { isProductNotFound, type ProductMatch, type StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import { ProductDetailsCache, selectProduct } from "./productSelection.js";

export class UnknownIngredientError extends Error {
  constructor(readonly ingredientId: string) {
    super(`Ingredient ${ingredientId} is not part of the plan`);
    this.name = "UnknownIngredientError";
  }
}

export class NoValidReplacementError extends Error {
  constructor(readonly ingredientId: string) {
    super(`No valid replacement for ingredient ${ingredientId}`);
    this.name = "NoValidReplacementError";
  }
}

export class ReplacementService {
  constructor(private readonly catalog: StoreCatalogPort) {}

  /** Returns the plan's lines with the ingredient switched to the best acceptable other product. */
  async replace(plan: StoredMealPlan, branchId: string, ingredientId: string): Promise<MatchedLine[]> {
    const line = plan.lines.find((candidate) => candidate.ingredientId === ingredientId);
    const ingredient = plan.dishes.flatMap((dish) => dish.ingredients).find((candidate) => candidate.ingredientId === ingredientId);
    if (!line || !ingredient) throw new UnknownIngredientError(ingredientId);

    const current = line.product?.providerProductId ?? null;
    let candidates: ProductMatch[] | null = null;
    if (current) {
      try {
        candidates = await this.catalog.findReplacements(branchId, current, ingredient.canonicalName);
      } catch (error) {
        // The current product is no longer sold: that is exactly when a replacement is needed.
        if (!isProductNotFound(error)) throw error;
      }
    }
    if (!candidates) {
      // Unmatched or delisted: search again and also look at replacements of what the store has.
      const found = await this.catalog.searchProducts(branchId, [
        { ingredientId, canonicalName: ingredient.canonicalName, amount: ingredient.amount, unit: ingredient.unit },
      ]);
      const related: ProductMatch[] = [];
      for (const match of found) {
        try {
          related.push(...(await this.catalog.findReplacements(branchId, match.providerProductId, ingredient.canonicalName)));
        } catch (error) {
          if (!isProductNotFound(error)) throw error;
        }
      }
      candidates = [...found, ...related];
    }
    candidates = candidates.filter((candidate) => candidate.providerProductId !== current);

    const chosen = await selectProduct(
      ingredient,
      candidates,
      { allergens: plan.allergens, exclusions: normalizeExclusions(plan.exclusions) },
      new ProductDetailsCache(this.catalog, branchId),
      "cheapest",
    );
    if (!chosen) throw new NoValidReplacementError(ingredientId);

    // The very first original stays the reference across repeated replacements; going back to it is
    // no longer a substitution.
    const original = line.replacementOf ?? current;
    const replacementOf = original === chosen.product.providerProductId ? null : original;
    return plan.lines.map((candidate) =>
      candidate.ingredientId === ingredientId ? { ...candidate, product: chosen.product, quantity: chosen.quantity, replacementOf } : candidate,
    );
  }
}
