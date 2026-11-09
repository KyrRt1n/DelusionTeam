import { describe, expect, it } from "vitest";
import {
  calculateLeftover,
  calculatePackagesNeeded,
  IncompatibleUnitsError,
  InvalidProductDataError,
  normalizeToBaseUnit,
} from "./packages.js";

describe("packages", () => {
  it("rounds the number of packages up (AC-US-6.1-01)", () => {
    expect(calculatePackagesNeeded(750, "g", 500, "g")).toBe(2);
  });

  it("does not buy an extra package when the need equals the package (AC-US-6.1-02)", () => {
    expect(calculatePackagesNeeded(500, "g", 500, "g")).toBe(1);
  });

  it("converts compatible units before comparing", () => {
    expect(calculatePackagesNeeded(1000, "g", 1, "kg")).toBe(1);
    expect(calculatePackagesNeeded(20, "ml", 1, "l")).toBe(1);
    expect(normalizeToBaseUnit(1.1, "kg")).toBe(1100);
    expect(calculatePackagesNeeded(1.1, "kg", 550, "g")).toBe(2);
  });

  it("rejects incompatible units instead of substituting silently", () => {
    expect(() => calculatePackagesNeeded(2, "pcs", 500, "g")).toThrow(IncompatibleUnitsError);
    expect(() => calculateLeftover(2, "pcs", 500, "g", 1)).toThrow(IncompatibleUnitsError);
  });

  it("rejects non-positive amounts and package sizes", () => {
    expect(() => calculatePackagesNeeded(0, "g", 500, "g")).toThrow("Invalid required amount");
    expect(() => calculatePackagesNeeded(10, "g", 0, "g")).toThrow(InvalidProductDataError);
    expect(() => calculatePackagesNeeded(10, "g", Number.NaN, "g")).toThrow("Invalid package size");
  });

  it("computes the leftover from several packages (AC-US-6.4-01)", () => {
    expect(calculateLeftover(750, "g", 500, "g", 2)).toBe(250);
  });

  it("returns zero, not a negative value, for an exact fit (AC-US-6.4-02)", () => {
    expect(calculateLeftover(1000, "g", 1, "kg", 1)).toBe(0);
    expect(calculateLeftover(1200, "g", 1, "kg", 1)).toBe(0);
  });
});
