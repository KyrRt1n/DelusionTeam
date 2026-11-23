// CatalogResolver — picks the store catalog per user (ADR-0009): the Silpo MCP adapter when
// CATALOG_PROVIDER=silpo AND the user has linked a Silpo account, otherwise the local mock catalog,
// which is always marked as demo data. Never an error just because Silpo is not connected.

import type { CatalogContext, CatalogResolver } from "../../domain/planning/MealPlanService.js";
import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";
import { MockCatalogAdapter } from "./MockCatalogAdapter.js";

/** Creates a Silpo catalog bound to the user's linked account, or null when there is none. */
export interface SilpoCatalogFactory {
  forUser(userId: string): Promise<StoreCatalogPort | null>;
}

export function createCatalogResolver(options: { provider: "mock" | "silpo"; silpo?: SilpoCatalogFactory | null; mock?: StoreCatalogPort }): CatalogResolver {
  const mock: CatalogContext = { catalog: options.mock ?? new MockCatalogAdapter(), provider: "mock", isDemoData: true };
  return async (userId) => {
    if (options.provider !== "silpo" || !options.silpo) return mock;
    const catalog = await options.silpo.forUser(userId);
    return catalog ? { catalog, provider: "silpo", isDemoData: false } : mock;
  };
}
