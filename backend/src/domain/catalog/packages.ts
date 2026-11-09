// Whole-package arithmetic (docs/COOKBOOK_CONSTRAINTS.md section 3.2).
// Pure functions: partial packages are never bought, only compatible units are compared.

import type { Unit } from "../ports/StoreCatalogPort.js";

export type BaseUnit = "g" | "ml" | "pcs";

export class IncompatibleUnitsError extends Error {
  constructor(left: Unit, right: Unit) {
    super(`Incompatible units: ${left} and ${right}`);
    this.name = "IncompatibleUnitsError";
  }
}

const BASE_UNIT: Record<Unit, BaseUnit> = { g: "g", kg: "g", ml: "ml", l: "ml", pcs: "pcs" };
const TO_BASE: Record<Unit, number> = { g: 1, kg: 1000, ml: 1, l: 1000, pcs: 1 };

/** Product data that cannot be used for arithmetic (for example a package size of 0). */
export class InvalidProductDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidProductDataError";
  }
}

// Three decimals remove float noise such as 1.1 * 1000 = 1100.0000000000002.
export const round3 = (value: number): number => Math.round(value * 1000) / 1000;

export function baseUnitOf(unit: Unit): BaseUnit {
  return BASE_UNIT[unit];
}

export function normalizeToBaseUnit(amount: number, unit: Unit): number {
  return round3(amount * TO_BASE[unit]);
}

export function calculatePackagesNeeded(
  requiredAmount: number,
  requiredUnit: Unit,
  packageSize: number,
  packageUnit: Unit,
): number {
  if (BASE_UNIT[requiredUnit] !== BASE_UNIT[packageUnit]) {
    throw new IncompatibleUnitsError(requiredUnit, packageUnit);
  }
  const required = normalizeToBaseUnit(requiredAmount, requiredUnit);
  const size = normalizeToBaseUnit(packageSize, packageUnit);
  if (required <= 0) throw new Error("Invalid required amount");
  if (!Number.isFinite(size) || size <= 0) throw new InvalidProductDataError("Invalid package size");
  return Math.ceil(required / size);
}

/** Leftover in the base unit after buying `packages` whole packages; never negative. */
export function calculateLeftover(
  requiredAmount: number,
  requiredUnit: Unit,
  packageSize: number,
  packageUnit: Unit,
  packages: number,
): number {
  if (BASE_UNIT[requiredUnit] !== BASE_UNIT[packageUnit]) {
    throw new IncompatibleUnitsError(requiredUnit, packageUnit);
  }
  const purchased = round3(packages * normalizeToBaseUnit(packageSize, packageUnit));
  return Math.max(0, round3(purchased - normalizeToBaseUnit(requiredAmount, requiredUnit)));
}
