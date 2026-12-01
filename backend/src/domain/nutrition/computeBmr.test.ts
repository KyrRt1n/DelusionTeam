import { describe, expect, it } from "vitest";
import { computeBmr } from "./NutritionCalculator.js";

describe("computeBmr (COOKBOOK_CONSTRAINTS.md §1.2)", () => {
  it("computes 1735 kcal/day for the reference demo profile (male, 25, 180 cm, 73 kg)", () => {
    expect(computeBmr("male", 25, 180, 73)).toBe(1735);
  });

  it("applies -161 for female profiles", () => {
    // 10 * 62 + 6.25 * 168 - 5 * 28 - 161 = 620 + 1050 - 140 - 161 = 1369
    expect(computeBmr("female", 28, 168, 62)).toBe(1369);
  });

  it("computes the midpoint between male and female for unspecified sex", () => {
    const male = computeBmr("male", 30, 175, 70);
    const female = computeBmr("female", 30, 175, 70);
    expect(computeBmr("unspecified", 30, 175, 70)).toBe((male + female) / 2);
  });
});
