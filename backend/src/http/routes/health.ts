// Health check route — GET /api/health
// Returns status of backend, catalog provider and DB connectivity.
// Shape is fixed by docs/API_CONTRACTS.md, section 7.

import type { FastifyInstance } from "fastify";

export type CatalogProviderName = "mock" | "silpo";

export interface HealthOptions {
  checkDb: () => Promise<boolean>;
  provider: () => CatalogProviderName;
  dbTimeoutMs?: number;
}

export function catalogProviderFromEnv(): CatalogProviderName {
  return process.env["CATALOG_PROVIDER"] === "silpo" ? "silpo" : "mock";
}

async function withTimeout(check: () => Promise<boolean>, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  try {
    return await Promise.race([check().catch(() => false), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function healthRoutes(app: FastifyInstance, options: HealthOptions): Promise<void> {
  app.get("/api/health", async (_req, reply) => {
    const db = await withTimeout(options.checkDb, options.dbTimeoutMs ?? 2000);
    return reply.send({ status: "ok", provider: options.provider(), db });
  });
}
