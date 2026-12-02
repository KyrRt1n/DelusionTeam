// PortionEstimator — "Менше" / "Більше" for a ready plan (US-5.8), in steps of 10% of the original portion.
// Amounts scale from the ORIGINAL (portionScale = 1) amounts, so repeated presses never drift;
// products stay the same, only whole packages, prices and leftovers are recomputed by the basket code.

import { calculatePackagesNeeded, round3 } from "../catalog/packages.js";
import type { MatchedLine, PlannedDish } from "../planning/types.js";

export type ResizeDirection = "smaller" | "larger";

/** One press of "Менше" / "Більше" changes the portion by 10% of the original: 0.9, 0.8 … or 1.1, 1.2 … */
export const PORTION_STEP = 0.1;
export const MIN_PORTION_SCALE = 0.5;
export const MAX_PORTION_SCALE = 2;

export class PortionLimitError extends Error {
  constructor(readonly direction: ResizeDirection, readonly portionScale: number) {
    super(`Portion scale ${portionScale} cannot go ${direction}`);
    this.name = "PortionLimitError";
  }
}

/** Snaps to the 0.1 grid, so float noise never accumulates (1.1 + 0.1 is exactly 1.2). */
function step(current: number, direction: ResizeDirection): number {
  const tenths = Math.round(current / PORTION_STEP) + (direction === "larger" ? 1 : -1);
  return Math.round(tenths * PORTION_STEP * 10) / 10;
}

export function nextPortionScale(current: number, direction: ResizeDirection): number {
  const next = step(current, direction);
  if (next < MIN_PORTION_SCALE || next > MAX_PORTION_SCALE) throw new PortionLimitError(direction, current);
  return next;
}

/** Whether one more press in this direction is still allowed (the UI disables the button otherwise). */
export function canResize(current: number, direction: ResizeDirection): boolean {
  const next = step(current, direction);
  return next >= MIN_PORTION_SCALE && next <= MAX_PORTION_SCALE;
}

/**
 * Pieces (eggs, bananas) stay whole: at least one, rounded to the nearest piece. A recipe that uses less than
 * one piece (a quarter of an egg) keeps scaling the fraction, so "Менше" never raises it to a whole piece.
 */
function scaledAmount(base: number, unit: PlannedDish["ingredients"][number]["unit"], scale: number): number {
  const value = base * scale;
  if (unit !== "pcs" || base < 1) return round3(value);
  return Math.max(1, Math.round(value));
}

export function resizeDishes(dishes: PlannedDish[], scale: number): PlannedDish[] {
  return dishes.map((dish) => ({
    ...dish,
    ingredients: dish.ingredients.map((ingredient) => {
      const base = ingredient.baseAmount ?? ingredient.amount;
      return { ...ingredient, baseAmount: base, amount: scaledAmount(base, ingredient.unit, scale) };
    }),
  }));
}

/** Per-ingredient package counts for the new amounts; the shopping list aggregates them again. */
export function resizeLines(dishes: PlannedDish[], lines: MatchedLine[]): MatchedLine[] {
  const ingredients = new Map(dishes.flatMap((dish) => dish.ingredients.map((ingredient) => [ingredient.ingredientId, ingredient] as const)));
  return lines.map((line) => {
    const ingredient = ingredients.get(line.ingredientId);
    if (!ingredient || !line.product) return line;
    return {
      ...line,
      quantity: calculatePackagesNeeded(ingredient.amount, ingredient.unit, line.product.packageSize, line.product.packageUnit),
    };
  });
}
