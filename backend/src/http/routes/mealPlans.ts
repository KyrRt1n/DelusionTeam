// /api/meal-plans routes: create (US-4.3, US-5.1, US-5.6, US-6.1, US-6.2, US-6.4), list and reopen (US-5.7),
// product replacement (US-6.3), portion resize (US-5.8), product cards and plan deletion.
// The user comes only from the signed session cookie; a plan of another user behaves as missing.

import { PassThrough } from "node:stream";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { NoValidReplacementError, UnknownIngredientError } from "../../domain/catalog/ReplacementService.js";
import { PortionLimitError } from "../../domain/nutrition/PortionEstimator.js";
import { DishNotInPlanError, RecipeUnavailableError } from "../../domain/planning/dishReplacement.js";
import { NoMatchingDishesError } from "../../domain/planning/MealPlanner.js";
import { PlanCatalogUnavailableError, PlanUpdateConflictError, ProductNotInPlanError, type MealPlanService } from "../../domain/planning/MealPlanService.js";
import type { ProfileService } from "../../domain/profile/ProfileService.js";
import { AuthExpiredError, CartWriteUnsupportedError, ProductNotFoundError, RateLimitedError, UpstreamTimeoutError } from "../../infra/catalog/errors.js";
import {
  CartResultSchema,
  ConfirmCartRequestSchema,
  CreateMealPlanBodySchema,
  DishAlternativesSchema,
  DishIdParamSchema,
  ListMealPlansQuerySchema,
  ProductIdParamSchema,
  RecalculateBodySchema,
  ReplaceDishBodySchema,
  ResizeBodySchema,
  toMealPlanListItem,
  toMealPlanResult,
  toProductCard,
} from "../schemas/mealPlans.js";

export interface MealPlansRouteOptions {
  service: MealPlanService;
  profiles: ProfileService;
  resolveUserId: (request: FastifyRequest) => Promise<string | null>;
}

interface Failure {
  status: number;
  body: { error: { code: string; message: string; details?: Record<string, unknown> } };
}

function failure(status: number, code: string, message: string, details?: Record<string, unknown>): Failure {
  return { status, body: { error: { code, message, ...(details ? { details } : {}) } } };
}

function fail(reply: FastifyReply, status: number, code: string, message: string, details?: Record<string, unknown>) {
  const { body } = failure(status, code, message, details);
  return reply.code(status).send(body);
}

/** Catalog failures shared by every route that talks to the store. Returns null for other errors. */
function catalogError(error: unknown): Failure | null {
  if (error instanceof ProductNotFoundError) return failure(404, "PRODUCT_NOT_FOUND", "Catalog product not found");
  if (error instanceof RateLimitedError) return failure(429, "RATE_LIMITED", "Catalog rate limit reached");
  if (error instanceof UpstreamTimeoutError || error instanceof AuthExpiredError || error instanceof PlanCatalogUnavailableError) {
    return failure(424, "PROVIDER_UNAVAILABLE", "Catalog is unavailable");
  }
  return null;
}

function catalogFailure(reply: FastifyReply, error: unknown) {
  const known = catalogError(error);
  return known ? reply.code(known.status).send(known.body) : null;
}

/** Known failures of plan creation; null for unexpected errors. */
function creationError(error: unknown): Failure | null {
  if (error instanceof NoMatchingDishesError) {
    return failure(422, "NO_MATCHING_DISHES", "No dishes match the saved conditions", { suggestions: error.suggestions });
  }
  return catalogError(error);
}

const wantsEventStream = (request: FastifyRequest) => (request.headers.accept ?? "").includes("text/event-stream");

/** Validates the response BEFORE a change is stored, so a response error never leaves a changed plan. */
const validateResponse = { validate: (plan: Parameters<typeof toMealPlanResult>[0]) => void toMealPlanResult(plan) };

const planId = (request: FastifyRequest) => z.string().uuid().safeParse((request.params as { id?: unknown }).id);

export async function mealPlansRoutes(app: FastifyInstance, options: MealPlansRouteOptions): Promise<void> {
  // Encapsulated in this plugin: every failure keeps the single error format and never leaks internals.
  app.setErrorHandler((error, request, reply) => {
    const status = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 400 && status < 500) return fail(reply, status === 415 ? 415 : 400, "VALIDATION_FAILED", "Invalid request");
    request.log.error({ err: error }, "meal plan request failed");
    return fail(reply, 500, "INTERNAL_ERROR", "Unexpected server error");
  });

  app.post("/api/meal-plans", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");

    const body = CreateMealPlanBodySchema.safeParse(request.body);
    if (!body.success) return fail(reply, 400, "VALIDATION_FAILED", "Invalid meal plan request", { field: "branchId" });

    const profile = await options.profiles.get(userId);
    if (!profile) return fail(reply, 404, "PROFILE_NOT_FOUND", "Preferences not found");

    try {
      const context = await options.service.catalogFor(userId);
      const branches = await context.catalog.listBranches({ branchId: body.data.branchId });
      if (branches.length === 0) return fail(reply, 400, "VALIDATION_FAILED", "Unknown branch", { field: "branchId" });
      if (wantsEventStream(request)) return streamCreation(request, reply, profile, body.data.branchId, context);
      // Build (and validate) the response BEFORE saving, so a response error never leaves an orphan plan.
      const result = await options.service.create(profile, body.data.branchId, context, toMealPlanResult);
      return reply.code(201).send(result);
    } catch (error) {
      const known = creationError(error);
      if (known) return reply.code(known.status).send(known.body);
      throw error;
    }
  });

  /**
   * Accept: text/event-stream — the same creation, answered as Server-Sent Events: `progress` while the plan
   * is built, then exactly one `plan` (the 201 body) or `error` ({ status, error } with the status the JSON
   * answer would have had). Checks before planning (auth, body, profile, branch) still answer as plain JSON.
   */
  function streamCreation(
    request: FastifyRequest, reply: FastifyReply, profile: Parameters<MealPlanService["create"]>[0], branchId: string,
    context: Awaited<ReturnType<MealPlanService["catalogFor"]>>,
  ) {
    const stream = new PassThrough();
    const send = (event: "progress" | "plan" | "error", data: unknown) => {
      if (!stream.writableEnded) stream.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    void (async () => {
      try {
        send("plan", await options.service.create(profile, branchId, context, toMealPlanResult, (progress) => send("progress", progress)));
      } catch (error) {
        const known = creationError(error);
        if (!known) request.log.error({ err: error }, "meal plan request failed");
        const { status, body } = known ?? failure(500, "INTERNAL_ERROR", "Unexpected server error");
        send("error", { status, ...body });
      } finally {
        stream.end();
      }
    })();
    return reply
      .code(200)
      .header("content-type", "text/event-stream; charset=utf-8")
      .header("cache-control", "no-cache, no-transform")
      .header("x-accel-buffering", "no")
      .send(stream);
  }

  app.get("/api/meal-plans", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const query = ListMealPlansQuerySchema.safeParse(request.query ?? {});
    if (!query.success) return fail(reply, 400, "VALIDATION_FAILED", "Invalid list request", { field: "limit" });
    const plans = await options.service.list(userId, query.data.limit);
    return reply.send(plans.map(toMealPlanListItem));
  });

  app.get("/api/meal-plans/:id", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");

    const id = planId(request);
    const plan = id.success ? await options.service.get(userId, id.data) : null;
    if (!plan) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    // Allergen warnings also cover allergens the user selected after planning (and legacy plans).
    const profile = await options.profiles.get(userId);
    return reply.send(toMealPlanResult(plan, profile?.allergens ?? []));
  });

  app.delete("/api/meal-plans/:id", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const id = planId(request);
    const deleted = id.success ? await options.service.delete(userId, id.data) : false;
    if (!deleted) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    return reply.code(204).send();
  });

  app.get("/api/meal-plans/:id/products/:productId", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const id = planId(request);
    if (!id.success) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    const productId = ProductIdParamSchema.safeParse((request.params as { productId?: unknown }).productId);
    if (!productId.success) return fail(reply, 404, "PRODUCT_NOT_FOUND", "Product is not part of the plan");

    try {
      const card = await options.service.productCard(userId, id.data, productId.data);
      if (!card) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
      return reply.send(toProductCard(card));
    } catch (error) {
      if (error instanceof ProductNotInPlanError) return fail(reply, 404, "PRODUCT_NOT_FOUND", "Product is not part of the plan");
      if (catalogFailure(reply, error)) return reply;
      throw error;
    }
  });

  app.post("/api/meal-plans/:id/recalculate", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const id = planId(request);
    if (!id.success) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    const body = RecalculateBodySchema.safeParse(request.body);
    if (!body.success) return fail(reply, 400, "VALIDATION_FAILED", "Invalid recalculation request", { field: "ingredientId" });

    try {
      const profile = await options.profiles.get(userId);
      const current = { allergens: profile?.allergens ?? [], exclusions: profile?.exclusions ?? [] };
      const plan = await options.service.replaceProduct(userId, id.data, body.data.ingredientId, current, validateResponse);
      if (!plan) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
      return reply.send(toMealPlanResult(plan, current.allergens));
    } catch (error) {
      if (error instanceof UnknownIngredientError) {
        return fail(reply, 400, "VALIDATION_FAILED", "Ingredient is not part of the plan", { field: "ingredientId" });
      }
      if (error instanceof PlanUpdateConflictError) return fail(reply, 409, "VALIDATION_FAILED", "The plan was changed concurrently, try again");
      if (error instanceof NoValidReplacementError) {
        return fail(reply, 404, "PRODUCT_NOT_FOUND", "No suitable replacement product", { ingredientId: error.ingredientId });
      }
      if (catalogFailure(reply, error)) return reply;
      throw error;
    }
  });

  app.get("/api/meal-plans/:id/dishes/:dishId/alternatives", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const id = planId(request);
    if (!id.success) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    const dishId = DishIdParamSchema.safeParse((request.params as { dishId?: unknown }).dishId);
    if (!dishId.success) return fail(reply, 400, "VALIDATION_FAILED", "Dish is not part of the plan", { field: "dishId" });
    const profile = await options.profiles.get(userId);
    if (!profile) return fail(reply, 404, "PROFILE_NOT_FOUND", "Preferences not found");

    try {
      const alternatives = await options.service.dishAlternatives(profile, id.data, dishId.data);
      if (!alternatives) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
      return reply.send(DishAlternativesSchema.parse({ alternatives }));
    } catch (error) {
      if (error instanceof DishNotInPlanError) return fail(reply, 400, "VALIDATION_FAILED", "Dish is not part of the plan", { field: "dishId" });
      if (catalogFailure(reply, error)) return reply;
      throw error;
    }
  });

  app.post("/api/meal-plans/:id/dishes/:dishId/replace", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const id = planId(request);
    if (!id.success) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    const dishId = DishIdParamSchema.safeParse((request.params as { dishId?: unknown }).dishId);
    if (!dishId.success) return fail(reply, 400, "VALIDATION_FAILED", "Dish is not part of the plan", { field: "dishId" });
    const body = ReplaceDishBodySchema.safeParse(request.body);
    if (!body.success) return fail(reply, 400, "VALIDATION_FAILED", "Invalid dish replacement request", { field: "recipeId" });
    const profile = await options.profiles.get(userId);
    if (!profile) return fail(reply, 404, "PROFILE_NOT_FOUND", "Preferences not found");

    try {
      const plan = await options.service.replaceDish(profile, id.data, dishId.data, body.data.recipeId, validateResponse);
      if (!plan) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
      return reply.send(toMealPlanResult(plan, profile.allergens));
    } catch (error) {
      if (error instanceof DishNotInPlanError) return fail(reply, 400, "VALIDATION_FAILED", "Dish is not part of the plan", { field: "dishId" });
      if (error instanceof RecipeUnavailableError) {
        return fail(reply, 422, "NO_MATCHING_DISHES", "The recipe no longer fits the conditions or the store", { recipeId: error.recipeId });
      }
      if (error instanceof PlanUpdateConflictError) return fail(reply, 409, "VALIDATION_FAILED", "The plan was changed concurrently, try again");
      if (catalogFailure(reply, error)) return reply;
      throw error;
    }
  });

  // Safe-Write: writes to the store cart only with the literal confirmation from the review screen.
  app.post("/api/meal-plans/:id/cart/confirm", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const id = planId(request);
    if (!id.success) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    const body = ConfirmCartRequestSchema.safeParse(request.body);
    if (!body.success) return fail(reply, 400, "VALIDATION_FAILED", "The cart write needs an explicit confirmation", { field: "confirmed" });

    try {
      const cart = await options.service.confirmCart(userId, id.data, body.data.confirmed);
      if (!cart) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
      return reply.send(CartResultSchema.parse(cart));
    } catch (error) {
      if (error instanceof CartWriteUnsupportedError) {
        return fail(reply, 424, "PROVIDER_UNAVAILABLE", "Writing to this store's cart is not available yet", { reason: "cart_write_unsupported" });
      }
      if (catalogFailure(reply, error)) return reply;
      throw error;
    }
  });

  app.post("/api/meal-plans/:id/resize", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    const id = planId(request);
    if (!id.success) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
    const body = ResizeBodySchema.safeParse(request.body);
    if (!body.success) return fail(reply, 400, "VALIDATION_FAILED", "Invalid resize request", { field: "direction" });

    try {
      const plan = await options.service.resize(userId, id.data, body.data.direction, validateResponse);
      if (!plan) return fail(reply, 404, "MEAL_PLAN_NOT_FOUND", "Meal plan not found");
      const profile = await options.profiles.get(userId);
      return reply.send(toMealPlanResult(plan, profile?.allergens ?? []));
    } catch (error) {
      if (error instanceof PlanUpdateConflictError) return fail(reply, 409, "VALIDATION_FAILED", "The plan was changed concurrently, try again");
      if (error instanceof PortionLimitError) {
        return fail(reply, 400, "VALIDATION_FAILED", "Portion size limit reached", {
          field: "direction",
          reason: "limit",
          portionScale: error.portionScale,
        });
      }
      throw error;
    }
  });
}
