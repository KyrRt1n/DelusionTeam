// Central branches: the short default list of the store-selection step. Every other branch is found by
// search, so the user is not handed hundreds of Silpo stores at once.

import type { Branch } from "../ports/StoreCatalogPort.js";

/** Maidan Nezalezhnosti, Kyiv: the reference "centre" for the default list. */
export const KYIV_CENTER = { latitude: 50.4501, longitude: 30.5234 } as const;
export const CENTRAL_BRANCH_COUNT = 3;

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in km (haversine). */
export function distanceKm(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }): number {
  const dLat = radians(to.latitude - from.latitude);
  const dLon = radians(to.longitude - from.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * The `count` branches nearest to the centre; branches without coordinates follow in their original
 * order (the mock catalog has none, so it keeps its own order).
 */
export function centralBranches(
  branches: readonly Branch[],
  count = CENTRAL_BRANCH_COUNT,
  center: { latitude: number; longitude: number } = KYIV_CENTER,
): Branch[] {
  const located = branches
    .filter((branch) => branch.location)
    .map((branch) => ({ branch, distance: distanceKm(center, branch.location ?? center) }))
    .sort((left, right) => left.distance - right.distance)
    .map(({ branch }) => branch);
  const rest = branches.filter((branch) => !branch.location);
  return [...located, ...rest].slice(0, Math.max(0, count));
}
