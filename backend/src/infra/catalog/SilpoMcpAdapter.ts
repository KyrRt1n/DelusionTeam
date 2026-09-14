// SilpoMcpAdapter — implementation of StoreCatalogPort over the official Silpo MCP.
// TODO [mcp-spike]: stub only. Real implementation after OAuth spike in Week 1.

import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";

export class SilpoMcpAdapter implements StoreCatalogPort {
  listBranches(): Promise<never> {
    throw new Error("SilpoMcpAdapter: not implemented yet");
  }
  searchProducts(): Promise<never> {
    throw new Error("SilpoMcpAdapter: not implemented yet");
  }
  getProductDetails(): Promise<never> {
    throw new Error("SilpoMcpAdapter: not implemented yet");
  }
  findReplacements(): Promise<never> {
    throw new Error("SilpoMcpAdapter: not implemented yet");
  }
  addItemsToCart(): Promise<never> {
    throw new Error("SilpoMcpAdapter: not implemented yet");
  }
  getCart(): Promise<never> {
    throw new Error("SilpoMcpAdapter: not implemented yet");
  }
}
