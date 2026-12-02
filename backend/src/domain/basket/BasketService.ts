// BasketService — shopping list, budget summary, leftovers and one cheapening attempt.
// All money math lives here, never in the LLM; the UI only derives the displayed remainder
// (budget - total) from these numbers. Writing to a real cart is Post-MVP and
// would require the user-confirmed Safe-Write flow, so nothing here talks to a cart.

import {
  baseUnitOf,
  calculateLeftover,
  calculatePackagesNeeded,
  IncompatibleUnitsError,
  InvalidProductDataError,
  normalizeToBaseUnit,
  round3,
  type BaseUnit,
} from "../catalog/packages.js";
import { hasDirectConflict } from "../allergens/allergenCheck.js";
import { CATALOG_CONCURRENCY, mapLimited } from "../catalog/mapLimited.js";
import { ProductDetailsCache, toPlannedProduct } from "../catalog/productSelection.js";
import { matchesExclusion, normalizeExclusions } from "../planning/exclusions.js";
import type { Allergen } from "../profile/types.js";
import { isProductNotFound, type ProductMatch, type StoreCatalogPort } from "../ports/StoreCatalogPort.js";
import type { MatchedLine, PlannedDish, PlannedIngredient, PlannedProduct } from "../planning/types.js";

export interface ShoppingItem {
  providerProductId: string;
  name: string;
  packageSize: number;
  packageUnit: PlannedProduct["packageUnit"];
  /** whole packages for ALL ingredients that share this product */
  quantity: number;
  /** price of one package */
  price: number;
  lineTotal: number;
  baseUnit: BaseUnit;
  requiredAmount: number;
  purchasedAmount: number;
  leftoverAmount: number;
  ingredientIds: string[];
  replacementOf: string | null;
  /** https photo of the product; null when the store has none */
  imageUrl: string | null;
}

export interface BasketSummary {
  totalPrice: number;
  budget: number;
  isOverBudget: boolean;
  overBudgetBy: number;
}

export interface ShoppingList {
  items: ShoppingItem[];
  missingIngredientIds: string[];
  /** false when any ingredient has no product: the total is then NOT a full receipt */
  isComplete: boolean;
  summary: BasketSummary;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export class BasketService {
  constructor(private readonly catalog: StoreCatalogPort) {}

  /** Pure: needs no catalog, so the HTTP layer can rebuild the list from a stored plan. */
  static buildShoppingList(dishes: PlannedDish[], lines: MatchedLine[], budget: number): ShoppingList {
    const ingredients = new Map<string, PlannedIngredient>(
      dishes.flatMap((dish) => dish.ingredients.map((ingredient) => [ingredient.ingredientId, ingredient] as const)),
    );
    const grouped = new Map<string, { product: PlannedProduct; required: number; baseUnit: BaseUnit; ids: string[]; replacementOf: string | null }>();
    const missingIngredientIds: string[] = [];

    for (const line of lines) {
      const ingredient = ingredients.get(line.ingredientId);
      if (!ingredient) throw new Error(`Unknown ingredient in plan: ${line.ingredientId}`);
      if (!line.product) {
        missingIngredientIds.push(line.ingredientId);
        continue;
      }
      const required = normalizeToBaseUnit(ingredient.amount, ingredient.unit);
      const entry = grouped.get(line.product.providerProductId);
      if (entry) {
        entry.required = round3(entry.required + required);
        entry.ids.push(line.ingredientId);
        entry.replacementOf ??= line.replacementOf;
      } else {
        grouped.set(line.product.providerProductId, {
          product: line.product,
          required,
          baseUnit: baseUnitOf(ingredient.unit),
          ids: [line.ingredientId],
          replacementOf: line.replacementOf,
        });
      }
    }

    const items = [...grouped.values()].map(({ product, required, baseUnit, ids, replacementOf }): ShoppingItem => {
      const quantity = calculatePackagesNeeded(required, baseUnit, product.packageSize, product.packageUnit);
      return {
        providerProductId: product.providerProductId,
        name: product.name,
        packageSize: product.packageSize,
        packageUnit: product.packageUnit,
        quantity,
        price: product.price,
        lineTotal: round2(product.price * quantity),
        baseUnit,
        requiredAmount: required,
        purchasedAmount: round3(quantity * normalizeToBaseUnit(product.packageSize, product.packageUnit)),
        leftoverAmount: calculateLeftover(required, baseUnit, product.packageSize, product.packageUnit, quantity),
        ingredientIds: ids,
        replacementOf,
        imageUrl: product.imageUrl ?? null,
      };
    });

    const totalPrice = round2(items.reduce((sum, item) => sum + item.lineTotal, 0));
    const isOverBudget = totalPrice > budget; // equality is not an overrun (AC-US-6.2-01)
    return {
      items,
      missingIngredientIds,
      isComplete: missingIngredientIds.length === 0,
      summary: { totalPrice, budget, isOverBudget, overBudgetBy: isOverBudget ? round2(totalPrice - budget) : 0 },
    };
  }

  /**
   * One cheapening attempt (AC-US-6.2-02/03): swap the most expensive product for the best cheaper
   * in-stock same-category replacement that does not match the user's exclusions. A product the store
   * cannot list replacements for (ProductNotFoundError) means "no cheaper option": the plan is returned
   * unchanged (still over budget). Other catalog errors propagate to the caller. No second attempt; the
   * result may still be over budget.
   * Candidates in direct conflict with the user's allergens are skipped like excluded ones.
   */
  async cheapenOnce(
    branchId: string,
    dishes: PlannedDish[],
    lines: MatchedLine[],
    budget: number,
    exclusions: readonly string[] = [],
    allergens: readonly Allergen[] = [],
  ): Promise<MatchedLine[]> {
    const current = BasketService.buildShoppingList(dishes, lines, budget);
    if (!current.summary.isOverBudget) return lines;
    const target = [...current.items].sort((left, right) => right.lineTotal - left.lineTotal)[0];
    if (!target) return lines;

    const ingredients = new Map(dishes.flatMap((dish) => dish.ingredients.map((ingredient) => [ingredient.ingredientId, ingredient] as const)));
    let best = lines;
    let bestTotal = current.summary.totalPrice;

    const excluded = normalizeExclusions(exclusions);
    const details = new ProductDetailsCache(this.catalog, branchId);
    const targetIngredient = target.ingredientIds.map((id) => ingredients.get(id)?.canonicalName).find(Boolean);
    let candidates: ProductMatch[];
    try {
      candidates = await this.catalog.findReplacements(branchId, target.providerProductId, targetIngredient);
    } catch (error) {
      if (isProductNotFound(error)) return lines;
      throw error;
    }
    // Details of every usable candidate are fetched a few at a time instead of one after another.
    const usable = candidates.filter((candidate) => candidate.inStock && !matchesExclusion(candidate.name, excluded));
    const fetched = await mapLimited(usable, CATALOG_CONCURRENCY, (candidate) => details.get(candidate.providerProductId));
    for (const [index, candidate] of usable.entries()) {
      const product = toPlannedProduct(candidate, fetched[index] ?? null);
      if (hasDirectConflict(allergens, product)) continue;
      try {
        const trial = lines.map((line): MatchedLine => {
          if (line.product?.providerProductId !== target.providerProductId) return line;
          const ingredient = ingredients.get(line.ingredientId);
          if (!ingredient) throw new Error(`Unknown ingredient in plan: ${line.ingredientId}`);
          const quantity = calculatePackagesNeeded(ingredient.amount, ingredient.unit, product.packageSize, product.packageUnit);
          // Keep the very first original when a substitution is substituted again.
          const original = line.replacementOf ?? target.providerProductId;
          return { ...line, product, quantity, replacementOf: original === product.providerProductId ? null : original };
        });
        const total = BasketService.buildShoppingList(dishes, trial, budget).summary.totalPrice;
        if (total < bestTotal) {
          best = trial;
          bestTotal = total;
        }
      } catch (error) {
        if (!(error instanceof IncompatibleUnitsError || error instanceof InvalidProductDataError)) throw error;
      }
    }
    return best;
  }
}
