// Catalog entry points: the per-user resolver (mock or Silpo, ADR-0009) and the adapters.

export { createCatalogResolver, type SilpoCatalogFactory } from "./CatalogResolver.js";
export { MockCatalogAdapter } from "./MockCatalogAdapter.js";
export { SilpoMcpAdapter } from "./SilpoMcpAdapter.js";
