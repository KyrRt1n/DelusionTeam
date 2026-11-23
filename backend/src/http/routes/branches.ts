// GET /api/branches?query= — store branches the user can plan with (store selection step).
// Without a query only the few central branches are returned; every other branch is found by search.
// The catalog is resolved per user: Silpo when the account is linked, otherwise the mock catalog
// (demo data, marked by the X-Catalog-Provider / X-Catalog-Demo headers; the body stays Branch[]).

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { centralBranches } from "../../domain/location/centralBranches.js";
import type { CatalogResolver } from "../../domain/planning/MealPlanService.js";
import { AuthExpiredError, RateLimitedError, UpstreamTimeoutError } from "../../infra/catalog/errors.js";

export interface BranchesRouteOptions {
  resolveCatalog: CatalogResolver;
  resolveUserId: (request: FastifyRequest) => Promise<string | null>;
}

export const BranchesQuerySchema = z.object({ query: z.string().trim().max(100).optional() }).strict();

export const BranchSchema = z.object({
  branchId: z.string().min(1),
  displayName: z.string().min(1),
  cityOrDistrict: z.string(),
  deliveryTypes: z.array(z.enum(["pickup", "courier", "express"])),
});

/** At most this many branches are returned; Silpo has hundreds of stores. */
export const MAX_BRANCHES = 50;

function fail(reply: FastifyReply, status: number, code: string, message: string, details?: Record<string, unknown>) {
  return reply.code(status).send({ error: { code, message, ...(details ? { details } : {}) } });
}

export async function branchesRoutes(app: FastifyInstance, options: BranchesRouteOptions): Promise<void> {
  app.setErrorHandler((error, request, reply) => {
    const status = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 400 && status < 500) return fail(reply, 400, "VALIDATION_FAILED", "Invalid request");
    request.log.error({ err: error }, "branches request failed");
    return fail(reply, 500, "INTERNAL_ERROR", "Unexpected server error");
  });

  app.get("/api/branches", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const query = BranchesQuerySchema.safeParse(request.query ?? {});
    if (!query.success) return fail(reply, 400, "VALIDATION_FAILED", "Invalid branch query", { field: "query" });

    try {
      const { catalog, provider, isDemoData } = await options.resolveCatalog(userId);
      const text = query.data.query || undefined;
      const branches = await catalog.listBranches(text ? { addressText: text } : {});
      // Coordinates are only for this choice: BranchSchema strips them from the response.
      const body = z.array(BranchSchema).parse(text ? branches.slice(0, MAX_BRANCHES) : centralBranches(branches));
      return reply.header("x-catalog-provider", provider).header("x-catalog-demo", String(isDemoData)).send(body);
    } catch (error) {
      if (error instanceof RateLimitedError) return fail(reply, 429, "RATE_LIMITED", "Catalog rate limit reached");
      if (error instanceof UpstreamTimeoutError || error instanceof AuthExpiredError) {
        return fail(reply, 424, "PROVIDER_UNAVAILABLE", "Catalog is unavailable");
      }
      throw error;
    }
  });
}
