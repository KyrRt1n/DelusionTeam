// POST /api/meal-plans and GET /api/meal-plans/:id (US-4.3, US-5.1, US-6.1, US-6.2, US-6.4).
// The user comes only from the signed session cookie; a plan of another user behaves as missing.

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { NoMatchingDishesError } from "../../domain/planning/MealPlanner.js";
import type { MealPlanService } from "../../domain/planning/MealPlanService.js";
import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";
import type { ProfileService } from "../../domain/profile/ProfileService.js";
import { AuthExpiredError, RateLimitedError, UpstreamTimeoutError } from "../../infra/catalog/errors.js";
import { CreateMealPlanBodySchema, toMealPlanResult } from "../schemas/mealPlans.js";

export interface MealPlansRouteOptions {
  service: MealPlanService;
  profiles: ProfileService;
  catalog: StoreCatalogPort;
  resolveUserId: (request: FastifyRequest) => Promise<string | null>;
}

function fail(reply: FastifyReply, status: number, code: string, message: string, details?: Record<string, unknown>) {
  return reply.code(status).send({ error: { code, message, ...(details ? { details } : {}) } });
}

export async function mealPlansRoutes(app: FastifyInstance, options: MealPlansRouteOptions): Promise<void> {
  app.post("/api/meal-plans", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");

    const body = CreateMealPlanBodySchema.safeParse(request.body);
    if (!body.success) return fail(reply, 400, "VALIDATION_FAILED", "Invalid meal plan request", { field: "branchId" });

    const profile = await options.profiles.get(userId);
    if (!profile) return fail(reply, 404, "PROFILE_NOT_FOUND", "Preferences not found");

    try {
      const branches = await options.catalog.listBranches({ branchId: body.data.branchId });
      if (branches.length === 0) return fail(reply, 400, "VALIDATION_FAILED", "Unknown branch", { field: "branchId" });
      const plan = await options.service.create(profile, body.data.branchId);
      return reply.code(201).send(toMealPlanResult(plan));
    } catch (error) {
      if (error instanceof NoMatchingDishesError) {
        return fail(reply, 422, "NO_MATCHING_DISHES", "No dishes match the saved conditions");
      }
      if (error instanceof RateLimitedError) return fail(reply, 429, "RATE_LIMITED", "Catalog rate limit reached");
      if (error instanceof UpstreamTimeoutError || error instanceof AuthExpiredError) {
        return fail(reply, 424, "PROVIDER_UNAVAILABLE", "Catalog is unavailable");
      }
      throw error;
    }
  });

  app.get("/api/meal-plans/:id", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");

    const id = z.string().uuid().safeParse((request.params as { id?: unknown }).id);
    const plan = id.success ? await options.service.get(userId, id.data) : null;
    if (!plan) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    return reply.send(toMealPlanResult(plan));
  });
}
