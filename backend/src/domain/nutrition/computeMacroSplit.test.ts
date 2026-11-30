import { describe, expect, it } from "vitest";
import { computeMacroSplit, MACRO_SPLIT } from "./NutritionCalculator.js";

describe("computeMacroSplit (COOKBOOK_CONSTRAINTS.md §1.5)", () => {
  it("keeps MACRO_SPLIT shares summing to 1.0 within ±0.001", () => {
    const sum = MACRO_SPLIT.protein + MACRO_SPLIT.fat + MACRO_SPLIT.carbs;
    expect(Math.abs(sum - 1.0)).toBeLessThanOrEqual(0.001);
  });

  it("computes macro grams from targetKcal using 4/9/4 kcal per gram", () => {
    const targetKcal = 2000;
    const macros = computeMacroSplit(targetKcal);
    expect(macros.targetProteinG).toBeCloseTo((2000 * 0.275) / 4, 5);
    expect(macros.targetFatG).toBeCloseTo((2000 * 0.275) / 9, 5);
    expect(macros.targetCarbsG).toBeCloseTo((2000 * 0.45) / 4, 5);

    const reconstructedKcal = macros.targetProteinG * 4 + macros.targetFatG * 9 + macros.targetCarbsG * 4;
    expect(reconstructedKcal).toBeCloseTo(targetKcal, 5);
  });
});
