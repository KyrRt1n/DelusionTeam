// MockCatalogAdapter — implementation of StoreCatalogPort over a local JSON catalog.
// Used for tests and demos when CATALOG_PROVIDER=mock.
// TODO [repo-init]: stub only. Real mock data to be added in Week 2.

import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";

export class MockCatalogAdapter implements StoreCatalogPort {
  listBranches(): Promise<never> {
    throw new Error("MockCatalogAdapter: not implemented yet");
  }
  searchProducts(): Promise<never> {
    throw new Error("MockCatalogAdapter: not implemented yet");
  }
  getProductDetails(): Promise<never> {
    throw new Error("MockCatalogAdapter: not implemented yet");
  }
  findReplacements(): Promise<never> {
    throw new Error("MockCatalogAdapter: not implemented yet");
  }
  addItemsToCart(): Promise<never> {
    throw new Error("MockCatalogAdapter: not implemented yet");
  }
  getCart(): Promise<never> {
    throw new Error("MockCatalogAdapter: not implemented yet");
  }
}
