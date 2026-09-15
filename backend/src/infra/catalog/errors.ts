// Shared domain errors thrown by both SilpoMcpAdapter and MockCatalogAdapter.
// Contract tests verify that both adapters throw these same types on failure.

export class ProductNotFoundError extends Error {
  constructor(productId: string) {
    super(`Product not found: ${productId}`);
    this.name = "ProductNotFoundError";
  }
}

export class RateLimitedError extends Error {
  constructor(public readonly retryAfterMs: number) {
    super("Rate limited");
    this.name = "RateLimitedError";
  }
}

export class UpstreamTimeoutError extends Error {
  constructor() {
    super("Upstream timeout");
    this.name = "UpstreamTimeoutError";
  }
}

export class AuthExpiredError extends Error {
  constructor() {
    super("Auth expired — re-authenticate required");
    this.name = "AuthExpiredError";
  }
}

/** Price or stock changed between display and cart confirmation. */
export class CartConflictError extends Error {
  constructor() {
    super("Cart conflict — price or stock changed");
    this.name = "CartConflictError";
  }
}
