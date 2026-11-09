import Fastify from "fastify";
import { afterAll, describe, expect, it } from "vitest";
import { BasketService } from "../../domain/basket/BasketService.js";
import { CatalogMatcher } from "../../domain/catalog/CatalogMatcher.js";
import { MealPlanner } from "../../domain/planning/MealPlanner.js";
import { MealPlanService, type MealPlanRepository } from "../../domain/planning/MealPlanService.js";
import type { StoredMealPlan } from "../../domain/planning/types.js";
import { ProfileService, type ProfileRepository } from "../../domain/profile/ProfileService.js";
import type { UserProfile } from "../../domain/profile/types.js";
import { createSession, readSession } from "../../infra/auth/session.js";
import { MockCatalogAdapter } from "../../infra/catalog/MockCatalogAdapter.js";
import { mealPlansRoutes } from "./mealPlans.js";

const firstUser = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const secondUser = "d9f91a8c-cc3d-47c0-9c0b-5a0b335cf90f";
const noProfileUser = "5b7a2f0e-1c3d-4e5f-8a9b-0c1d2e3f4a5b";
const secret = "test-secret-with-at-least-thirty-two-characters";
const cookie = (userId: string) => ({ cookie: `cooksi_session=${createSession(userId, secret)}` });

const profile = (userId: string, overrides: Partial<UserProfile> = {}): UserProfile => ({
  userId,
  sex: "female",
  ageYears: 28,
  heightCm: 168,
  weightKg: 62,
  targetWeightKg: null,
  activityLevel: "light",
  goal: "maintain",
  manualOverride: null,
  isDemoProfile: false,
  appliances: ["stove"],
  budgetPerDay: 500,
  budgetLevel: null,
  servings: 2,
  maxCookingMinutes: 30,
  allergens: [],
  exclusions: [],
  goalFreeText: null,
  updatedAt: "2026-11-09T10:00:00.000Z",
  ...overrides,
});

class MemoryProfiles implements ProfileRepository {
  constructor(private readonly items: Map<string, UserProfile>) {}
  async findByUserId(userId: string) {
    return this.items.get(userId) ?? null;
  }
  async save(value: UserProfile) {
    this.items.set(value.userId, value);
    return value;
  }
}

class MemoryPlans implements MealPlanRepository {
  readonly plans = new Map<string, StoredMealPlan>();
  async save(plan: StoredMealPlan) {
    this.plans.set(plan.id, plan);
  }
  async findById(userId: string, id: string) {
    const plan = this.plans.get(id);
    return plan && plan.userId === userId ? plan : null;
  }
}

const profiles = new Map<string, UserProfile>([
  [firstUser, profile(firstUser)],
  [secondUser, profile(secondUser, { appliances: ["kettle"] })],
]);
const plans = new MemoryPlans();
const catalog = new MockCatalogAdapter();
const app = Fastify();
app.register(mealPlansRoutes, {
  service: new MealPlanService(plans, new MealPlanner(), new CatalogMatcher(catalog), new BasketService(catalog)),
  profiles: new ProfileService(new MemoryProfiles(profiles)),
  catalog,
  resolveUserId: async (request) => readSession(request, secret),
});

afterAll(async () => {
  await app.close();
});

const post = (userId: string | null, payload: unknown) =>
  app.inject({ method: "POST", url: "/api/meal-plans", ...(userId ? { headers: cookie(userId) } : {}), payload: payload as object });

describe("POST /api/meal-plans", () => {
  it("rejects requests without a session", async () => {
    const response = await post(null, { branchId: "vasylkivska" });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe("AUTH_EXPIRED");
  });

  it("validates the body strictly", async () => {
    for (const payload of [{}, { branchId: "" }, { branchId: "vasylkivska", budget: 1 }]) {
      const response = await post(firstUser, payload);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("VALIDATION_FAILED");
    }
  });

  it("rejects an unknown branch", async () => {
    const response = await post(firstUser, { branchId: "nowhere" });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.details).toEqual({ field: "branchId" });
  });

  it("returns 404 when no preferences are saved", async () => {
    const response = await post(noProfileUser, { branchId: "vasylkivska" });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("PROFILE_NOT_FOUND");
  });

  it("returns 422 when nothing matches the saved conditions", async () => {
    const response = await post(secondUser, { branchId: "vasylkivska" });
    expect(response.statusCode).toBe(422);
    expect(response.json().error.code).toBe("NO_MATCHING_DISHES");
  });

  it("creates, stores and returns a plan with a consistent shopping list", async () => {
    const response = await post(firstUser, { branchId: "vasylkivska" });
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(plans.plans.has(body.mealPlanId)).toBe(true);
    expect(body.dishes).toHaveLength(2);
    expect(body.summary.budget).toBe(500);
    const sum = body.shoppingList.items.reduce((total: number, item: { lineTotal: number }) => total + item.lineTotal, 0);
    expect(Math.round(sum * 100) / 100).toBe(body.summary.totalPrice);
    expect(body.shoppingList.isComplete).toBe(true);
    for (const item of body.shoppingList.items) {
      expect(item.purchasedAmount).toBeGreaterThanOrEqual(item.requiredAmount);
    }
  });

  it("marks a missing product and an incomplete list for a branch that does not sell it", async () => {
    const response = await post(firstUser, { branchId: "antonovycha" });
    expect(response.statusCode).toBe(201);
    expect(response.json().shoppingList.isComplete).toBe(false);
    expect(response.json().shoppingList.missingIngredientIds).toHaveLength(1);
  });

  it("reports an explicit overrun for a tiny budget", async () => {
    profiles.set(firstUser, profile(firstUser, { budgetPerDay: 100 }));
    const body = (await post(firstUser, { branchId: "vasylkivska" })).json();
    profiles.set(firstUser, profile(firstUser));
    expect(body.status).toBe("over_budget");
    expect(body.summary.isOverBudget).toBe(true);
    expect(body.summary.overBudgetBy).toBeCloseTo(body.summary.totalPrice - 100, 2);
  });
});

describe("GET /api/meal-plans/:id", () => {
  it("returns the stored plan identically to the creation response", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json();
    const response = await app.inject({ method: "GET", url: `/api/meal-plans/${created.mealPlanId}`, headers: cookie(firstUser) });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(created);
  });

  it("requires a session", async () => {
    const response = await app.inject({ method: "GET", url: "/api/meal-plans/b6a1e2c4-2f1a-4c3e-9a8b-1d2e3f4a5b6c" });
    expect(response.statusCode).toBe(401);
  });

  it("hides plans of other users and malformed ids behind the same 404", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json();
    for (const [url, user] of [
      [`/api/meal-plans/${created.mealPlanId}`, secondUser],
      ["/api/meal-plans/not-a-uuid", firstUser],
      ["/api/meal-plans/b6a1e2c4-2f1a-4c3e-9a8b-1d2e3f4a5b6c", firstUser],
    ] as const) {
      const response = await app.inject({ method: "GET", url, headers: cookie(user) });
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe("MEAL_PLAN_NOT_FOUND");
    }
  });
});
