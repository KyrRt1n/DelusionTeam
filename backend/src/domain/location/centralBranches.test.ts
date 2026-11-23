import { describe, expect, it } from "vitest";
import type { Branch } from "../ports/StoreCatalogPort.js";
import { centralBranches, distanceKm, KYIV_CENTER } from "./centralBranches.js";

const branch = (branchId: string, location?: { latitude: number; longitude: number }): Branch => ({
  branchId,
  displayName: `Сільпо ${branchId}`,
  cityOrDistrict: "Київ",
  deliveryTypes: ["pickup"],
  ...(location ? { location } : {}),
});

describe("centralBranches", () => {
  it("measures distance in kilometres", () => {
    // Maidan -> Obolon (north), roughly 8 km.
    expect(distanceKm(KYIV_CENTER, { latitude: 50.5202, longitude: 30.5145 })).toBeGreaterThan(7);
    expect(distanceKm(KYIV_CENTER, { latitude: 50.5202, longitude: 30.5145 })).toBeLessThan(9);
    expect(distanceKm(KYIV_CENTER, KYIV_CENTER)).toBe(0);
  });

  it("returns the three branches nearest to the centre, nearest first", () => {
    const branches = [
      branch("obolon", { latitude: 50.5202, longitude: 30.5145 }),
      branch("lviv", { latitude: 49.8397, longitude: 24.0297 }),
      branch("khreshchatyk", { latitude: 50.4475, longitude: 30.5225 }),
      branch("pechersk", { latitude: 50.4378, longitude: 30.5412 }),
      branch("no-coordinates"),
    ];
    expect(centralBranches(branches).map((item) => item.branchId)).toEqual(["khreshchatyk", "pechersk", "obolon"]);
  });

  it("keeps the original order for branches without coordinates and never exceeds the count", () => {
    const branches = [branch("a"), branch("b"), branch("c"), branch("d")];
    expect(centralBranches(branches).map((item) => item.branchId)).toEqual(["a", "b", "c"]);
    expect(centralBranches(branches, 2).map((item) => item.branchId)).toEqual(["a", "b"]);
    expect(centralBranches([], 3)).toEqual([]);
  });

  it("puts located branches before unlocated ones", () => {
    const branches = [branch("unknown"), branch("far", { latitude: 49.8397, longitude: 24.0297 })];
    expect(centralBranches(branches).map((item) => item.branchId)).toEqual(["far", "unknown"]);
  });
});
