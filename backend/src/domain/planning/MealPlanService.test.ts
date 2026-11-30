import { describe, expect, it } from "vitest";
import { createCatalogResolver } from "../../infra/catalog/CatalogResolver.js";
import { MockCatalogAdapter } from "../../infra/catalog/MockCatalogAdapter.js";
import { AuditService, type AuditLogEntry } from "../audit/AuditService.js";
import type { UserProfile } from "../profile/types.js";
import { MealPlanner } from "./MealPlanner.js";
import {
  MealPlanService,
  type MealPlanRepository,
  type MealPlanSummary,
  type UpdateResult,
} from "./MealPlanService.js";
import type { StoredMealPlan } from "./types.js";

const userId = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const otherUserId = "d9f91a8c-cc3d-47c0-9c0b-5a0b335cf90f";

const testProfile = (overrides: Partial<UserProfile> = {}): UserProfile => ({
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

class MemoryPlans implements MealPlanRepository {
  readonly plans = new Map<string, StoredMealPlan>();

  async save(plan: StoredMealPlan) {
    this.plans.set(plan.id, structuredClone(plan));
  }

  async findById(ownerId: string, id: string) {
    const plan = this.plans.get(id);
    return plan && plan.userId === ownerId ? structuredClone(plan) : null;
  }

  async list(ownerId: string, limit: number): Promise<MealPlanSummary[]> {
    return [...this.plans.values()]
      .filter((plan) => plan.userId === ownerId)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .slice(0, limit)
      .map((plan) => ({
        id: plan.id,
        status: plan.status,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
        budget: plan.budget,
        totalPrice: plan.totalPrice,
        servings: plan.servings,
        portionScale: plan.portionScale,
        branchId: plan.branchId,
        catalogProvider: plan.catalogProvider,
        dishTitles: plan.dishes.map((dish) => dish.title),
      }));
  }

  async delete(ownerId: string, id: string) {
    const plan = this.plans.get(id);
    return plan?.userId === ownerId ? this.plans.delete(id) : false;
  }

  async update(plan: StoredMealPlan, expectedUpdatedAt: Date): Promise<UpdateResult> {
    const stored = this.plans.get(plan.id);
    if (!stored || stored.userId !== plan.userId) return "missing";
    if (stored.updatedAt.getTime() !== expectedUpdatedAt.getTime()) return "conflict";
    this.plans.set(plan.id, structuredClone(plan));
    return "updated";
  }
}

function setup() {
  const repository = new MemoryPlans();
  const entries: AuditLogEntry[] = [];
  const audit = new AuditService((entry) => entries.push(entry));
  const resolveCatalog = createCatalogResolver({ provider: "mock", mock: new MockCatalogAdapter() });
  const service = new MealPlanService(
    repository,
    new MealPlanner(),
    resolveCatalog,
    undefined,
    undefined,
    undefined,
    audit,
  );
  return { service, entries, resolveCatalog };
}

describe("MealPlanService audit logging", () => {
  it("logs meal_plan_created without PII on create", async () => {
    const { service, entries, resolveCatalog } = setup();
    const context = await resolveCatalog(userId);
    const created = await service.create(testProfile(), "vasylkivska", context, (plan) => plan);

    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry?.event).toBe("meal_plan_created");
    expect(entry?.metadata).toMatchObject({
      planId: created.id,
      status: created.status,
      provider: created.catalogProvider,
      dishCount: created.dishes.length,
    });
    expect(typeof entry?.metadata.latencyMs).toBe("number");
    expect(entry?.metadata.latencyMs).toBeGreaterThanOrEqual(0);
    expect(entry?.metadata).not.toHaveProperty("userId");
  });

  it("logs meal_plan_resized without PII on resize", async () => {
    const { service, entries, resolveCatalog } = setup();
    const context = await resolveCatalog(userId);
    const created = await service.create(testProfile(), "vasylkivska", context, (plan) => plan);
    entries.length = 0;

    const resized = await service.resize(userId, created.id, "larger");
    expect(resized).not.toBeNull();
    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry?.event).toBe("meal_plan_resized");
    expect(entry?.metadata).toMatchObject({
      planId: resized?.id,
      status: resized?.status,
      provider: resized?.catalogProvider,
      direction: "larger",
      portionScale: resized?.portionScale,
    });
    expect(typeof entry?.metadata.latencyMs).toBe("number");
    expect(entry?.metadata.latencyMs).toBeGreaterThanOrEqual(0);
    expect(entry?.metadata).not.toHaveProperty("userId");
  });

  it("logs meal_plan_product_replaced without PII on replaceProduct", async () => {
    const { service, entries, resolveCatalog } = setup();
    const context = await resolveCatalog(userId);
    const created = await service.create(testProfile(), "vasylkivska", context, (plan) => plan);
    const chicken = created.dishes.flatMap((dish) => dish.ingredients).find((item) => item.canonicalName === "куряче філе");
    if (!chicken) throw new Error("expected chicken ingredient in generated plan");
    entries.length = 0;

    const updated = await service.replaceProduct(userId, created.id, chicken.ingredientId);
    expect(updated).not.toBeNull();
    expect(entries).toHaveLength(1);
    const entry = entries[0];
    expect(entry?.event).toBe("meal_plan_product_replaced");
    expect(entry?.metadata).toMatchObject({
      planId: updated?.id,
      status: updated?.status,
      provider: updated?.catalogProvider,
      ingredientId: chicken.ingredientId,
    });
    expect(typeof entry?.metadata.latencyMs).toBe("number");
    expect(entry?.metadata.latencyMs).toBeGreaterThanOrEqual(0);
    expect(entry?.metadata).not.toHaveProperty("userId");
  });

  it("does not log when resize or replaceProduct returns null", async () => {
    const { service, entries, resolveCatalog } = setup();
    const context = await resolveCatalog(userId);
    const created = await service.create(testProfile(), "vasylkivska", context, (plan) => plan);
    const chicken = created.dishes.flatMap((dish) => dish.ingredients).find((item) => item.canonicalName === "куряче філе");
    if (!chicken) throw new Error("expected chicken ingredient in generated plan");
    entries.length = 0;

    const missingResize = await service.resize(otherUserId, created.id, "larger");
    const missingReplace = await service.replaceProduct(otherUserId, created.id, chicken.ingredientId);

    expect(missingResize).toBeNull();
    expect(missingReplace).toBeNull();
    expect(entries).toHaveLength(0);
  });
});
