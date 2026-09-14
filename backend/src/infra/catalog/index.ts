// Catalog factory: selects the adapter based on CATALOG_PROVIDER env variable.
// Default: "mock" (safe for local dev and CI without external connectivity).

import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";
import { SilpoMcpAdapter } from "./SilpoMcpAdapter.js";
import { MockCatalogAdapter } from "./MockCatalogAdapter.js";

export function createCatalogPort(): StoreCatalogPort {
  const provider = process.env["CATALOG_PROVIDER"] ?? "mock";
  if (provider === "silpo") {
    return new SilpoMcpAdapter();
  }
  if (provider === "mock") {
    return new MockCatalogAdapter();
  }
  throw new Error(`Unknown CATALOG_PROVIDER: ${provider}. Expected "mock" or "silpo".`);
}
