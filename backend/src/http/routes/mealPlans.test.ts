import Fastify from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { MealPlanner } from "../../domain/planning/MealPlanner.js";
import { MealPlanService, type MealPlanRepository, type MealPlanSummary, type UpdateResult } from "../../domain/planning/MealPlanService.js";
import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";
import { createCatalogResolver } from "../../infra/catalog/CatalogResolver.js";
import type { StoredMealPlan } from "../../domain/planning/types.js";
import { ProfileService, type ProfileRepository } from "../../domain/profile/ProfileService.js";
import type { UserProfile } from "../../domain/profile/types.js";
import { createSession, readSession } from "../../infra/auth/session.js";
import { MockCatalogAdapter } from "../../infra/catalog/MockCatalogAdapter.js";
import { MOCK_PRODUCTS } from "../../infra/catalog/mockCatalogData.js";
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
    this.plans.set(plan.id, structuredClone(plan));
  }
  async findById(userId: string, id: string) {
    const plan = this.plans.get(id);
    return plan && plan.userId === userId ? structuredClone(plan) : null;
  }
  async list(userId: string, limit: number): Promise<MealPlanSummary[]> {
    return [...this.plans.values()]
      .filter((plan) => plan.userId === userId)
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
  async delete(userId: string, id: string) {
    const plan = this.plans.get(id);
    return plan?.userId === userId ? this.plans.delete(id) : false;
  }
  async update(plan: StoredMealPlan, expectedUpdatedAt: Date): Promise<UpdateResult> {
    const stored = this.plans.get(plan.id);
    if (!stored || stored.userId !== plan.userId) return "missing";
    if (stored.updatedAt.getTime() !== expectedUpdatedAt.getTime()) return "conflict";
    this.plans.set(plan.id, structuredClone(plan));
    return "updated";
  }
}

const serviceWith = (repository: MealPlanRepository, catalog: StoreCatalogPort, now?: () => Date) =>
  new MealPlanService(repository, new MealPlanner(), createCatalogResolver({ provider: "mock", mock: catalog }), undefined, now);

const profiles = new Map<string, UserProfile>([
  [firstUser, profile(firstUser)],
  [secondUser, profile(secondUser, { appliances: ["kettle"] })],
]);
const plans = new MemoryPlans();
const catalog = new MockCatalogAdapter();
const app = Fastify();
app.register(mealPlansRoutes, {
  service: serviceWith(plans, catalog),
  profiles: new ProfileService(new MemoryProfiles(profiles)),
  resolveUserId: async (request) => readSession(request, secret),
});

afterAll(async () => {
  await app.close();
});

// Plans rotate dishes against the user's recent plans, so every test starts with an empty history:
// tests must not depend on the plans earlier tests created.
beforeEach(() => {
  plans.plans.clear();
});

const post = (userId: string | null, payload: unknown) =>
  app.inject({ method: "POST", url: "/api/meal-plans", ...(userId ? { headers: cookie(userId) } : {}), payload: payload as object });

const postStream = (userId: string, payload: unknown) =>
  app.inject({
    method: "POST", url: "/api/meal-plans", headers: { ...cookie(userId), accept: "text/event-stream" }, payload: payload as object,
  });

/** Parses a complete SSE body into its events. */
function events(body: string): Array<{ event: string; data: Record<string, unknown> }> {
  return body.split("\n\n").filter((chunk) => chunk.trim()).map((chunk) => {
    const event = /^event: (.+)$/m.exec(chunk)?.[1] ?? "";
    const data = /^data: (.+)$/m.exec(chunk)?.[1] ?? "{}";
    return { event, data: JSON.parse(data) as Record<string, unknown> };
  });
}

describe("POST /api/meal-plans with Accept: text/event-stream", () => {
  it("streams forward-only progress and ends with the same plan the JSON answer would return", async () => {
    const response = await postStream(firstUser, { branchId: "vasylkivska" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    const stream = events(response.body);
    const progress = stream.filter(({ event }) => event === "progress").map(({ data }) => data);
    const stages = [...new Set(progress.map(({ stage }) => stage))];
    expect(stages).toEqual(["dishes", "products", "basket"]);
    const counts = progress.map(({ checkedVariants }) => checkedVariants as number);
    expect(counts).toEqual([...counts].sort((left, right) => left - right));
    expect(counts.at(-1)).toBeGreaterThan(0);

    const last = stream.at(-1);
    expect(last?.event).toBe("plan");
    expect(stream.filter(({ event }) => event === "plan" || event === "error")).toHaveLength(1);
    const plan = last?.data as unknown as Body;
    expect(plans.plans.has(plan.mealPlanId)).toBe(true);
    expect(plan.dishes).toHaveLength(2);
  });

  it("ends with an error event that carries the status and the single error format", async () => {
    const response = await postStream(secondUser, { branchId: "vasylkivska" });
    expect(response.statusCode).toBe(200);
    const last = events(response.body).at(-1);
    expect(last?.event).toBe("error");
    expect(last?.data).toMatchObject({ status: 422, error: { code: "NO_MATCHING_DISHES" } });
  });

  it("answers checks before planning as plain JSON", async () => {
    const response = await postStream(firstUser, { branchId: "nowhere" });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_FAILED");
  });
});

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
    // US-4.4: advice is a list of typed suggestions (possibly empty), never an allergen relaxation.
    const suggestions: unknown = response.json().error.details?.suggestions;
    expect(Array.isArray(suggestions)).toBe(true);
    for (const suggestion of suggestions as Array<{ kind: string }>) {
      expect(["increase_time", "add_appliances", "remove_exclusion", "change_store"]).toContain(suggestion.kind);
    }
    // Only a kettle: the advice names an appliance to add.
    expect((suggestions as Array<{ kind: string }>).some((suggestion) => suggestion.kind === "add_appliances")).toBe(true);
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

  it("returns 201 with over_budget when no ready recipe fits the budget", async () => {
    profiles.set(firstUser, profile(firstUser, { budgetPerDay: 100 }));
    const response = await post(firstUser, { branchId: "vasylkivska" });
    profiles.set(firstUser, profile(firstUser));
    expect(response.statusCode).toBe(201);
    const body = response.json() as Body;
    expect(body.status).toBe("over_budget");
    expect(body.summary.budget).toBe(100);
    expect(body.summary.isOverBudget).toBe(true);
    expect(body.summary.overBudgetBy).toBeGreaterThan(0);

    const reopened = await app.inject({ method: "GET", url: `/api/meal-plans/${body.mealPlanId}`, headers: cookie(firstUser) });
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json()).toEqual(body);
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

describe("failure handling", () => {
  const build = (repository: MealPlanRepository, products?: ConstructorParameters<typeof MockCatalogAdapter>[0]) => {
    const failing = Fastify({ logger: false });
    const cat = new MockCatalogAdapter(products);
    failing.register(mealPlansRoutes, {
      service: serviceWith(repository, cat),
      profiles: new ProfileService(new MemoryProfiles(new Map([[firstUser, profile(firstUser)]]))),
      resolveUserId: async (request) => readSession(request, secret),
    });
    return failing;
  };
  const request = (target: ReturnType<typeof build>, payload: string | object, contentType = "application/json") =>
    target.inject({ method: "POST", url: "/api/meal-plans", headers: { ...cookie(firstUser), "content-type": contentType }, payload: payload as string });

  it("answers a storage failure in the single error format without leaking internals", async () => {
    const target = build({
      async save() { throw new Error("connection to db.internal:5432 refused"); },
      async findById() { return null; },
      async list() { return []; },
      async update(): Promise<UpdateResult> { return "missing"; },
      async delete() { return false; },
    });
    const response = await request(target, JSON.stringify({ branchId: "vasylkivska" }));
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } });
    expect(response.body).not.toContain("db.internal");
    await target.close();
  });

  it("maps malformed JSON and an unsupported content type to the error format", async () => {
    const target = build(new MemoryPlans());
    const broken = await request(target, "{not json");
    expect(broken.statusCode).toBe(400);
    expect(broken.json().error.code).toBe("VALIDATION_FAILED");
    const wrongType = await request(target, "<branchId>1</branchId>", "application/xml");
    expect(wrongType.statusCode).toBe(415);
    expect(wrongType.json().error.code).toBe("VALIDATION_FAILED");
    await target.close();
  });

  it("does not store a plan whose response cannot be built", async () => {
    const repository = new MemoryPlans();
    const target = build(repository, MOCK_PRODUCTS.map((product) => ({ ...product, name: "" })));
    const response = await request(target, JSON.stringify({ branchId: "vasylkivska" }));
    expect(response.statusCode).toBe(500);
    expect(response.json().error.code).toBe("INTERNAL_ERROR");
    expect(repository.plans.size).toBe(0);
    await target.close();
  });
});

type Body = {
  mealPlanId: string;
  status: string;
  portion: { scale: number; canMakeSmaller: boolean; canMakeLarger: boolean };
  catalog: { provider: string; isDemoData: boolean };
  dishes: Array<{ dishId: string; title: string; minutes: number; ingredients: Array<{ ingredientId: string; canonicalName: string; amount: number }>; nutrition: { isComplete: boolean } }>;
  matchedIngredients: Array<{
    ingredientId: string;
    match: { providerProductId: string; name: string } | null;
    replacementOf: string | null;
    nutrition: { source: string; perServing: unknown };
    allergenRisk: { status: string; warningReasons: string[] };
  }>;
  shoppingList: { items: Array<{ providerProductId: string; name: string; price: number; quantity: number; lineTotal: number; replacementOf: string | null }>; isComplete: boolean };
  summary: { totalPrice: number; budget: number; isOverBudget: boolean; overBudgetBy: number };
};
const ingredientByName = (body: Body, name: string) => {
  const found = body.dishes.flatMap((dish) => dish.ingredients).find((ingredient) => ingredient.canonicalName === name);
  if (!found) throw new Error(`no ingredient ${name}`);
  return found;
};
const lineOf = (body: Body, ingredientId: string) => body.matchedIngredients.find((line) => line.ingredientId === ingredientId);
const withProfile = async <T>(overrides: Partial<UserProfile>, run: () => Promise<T>): Promise<T> => {
  profiles.set(firstUser, profile(firstUser, overrides));
  try {
    return await run();
  } finally {
    profiles.set(firstUser, profile(firstUser));
  }
};
const action = (userId: string | null, id: string, kind: "recalculate" | "resize", payload: unknown) =>
  app.inject({
    method: "POST",
    url: `/api/meal-plans/${id}/${kind}`,
    ...(userId ? { headers: cookie(userId) } : {}),
    payload: payload as object,
  });

describe("plan contents: nutrition, allergens, automatic replacement, demo marker", () => {
  it("marks plans from the mock catalog as demo data and stores the branch", async () => {
    const body = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body & { branchId: string };
    expect(body.catalog).toEqual({ provider: "mock", isDemoData: true });
    expect(body.branchId).toBe("vasylkivska");
    expect(body.portion).toEqual({ scale: 1, canMakeSmaller: true, canMakeLarger: true });
  });

  it("AC-US-6.3-01: replaces an out-of-stock product automatically and marks the substitution", async () => {
    const body = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const tuna = lineOf(body, ingredientByName(body, "тунець консервований").ingredientId);
    expect(tuna?.replacementOf).toBe("mock-tuna-185");
    expect(tuna?.match?.providerProductId).toBe("mock-sardine-240");
    expect(body.shoppingList.items.find((item) => item.providerProductId === "mock-sardine-240")?.replacementOf).toBe("mock-tuna-185");
  });

  it("AC-US-5.4-01/02: shows product nutrition with its source and an incomplete total for unknown data", async () => {
    const body = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const chicken = lineOf(body, ingredientByName(body, "куряче філе").ingredientId);
    expect(chicken?.nutrition.source).toBe("product");
    const herbs = lineOf(body, ingredientByName(body, "зелень").ingredientId);
    expect(herbs?.nutrition).toEqual({ source: "unknown", perServing: null });
    expect(body.dishes.find((dish) => dish.title.includes("Омлет"))?.nutrition.isComplete).toBe(false);
  });

  it("AC-US-5.5-01/02: warns about traces and missing compositions for the selected allergens", async () => {
    const body = await withProfile({ allergens: ["gluten"] }, async () => (await post(firstUser, { branchId: "vasylkivska" })).json() as Body);
    const buckwheat = lineOf(body, ingredientByName(body, "гречана крупа").ingredientId);
    expect(buckwheat?.allergenRisk).toMatchObject({ status: "warning", warningReasons: ["possible_trace"] });
    const herbs = lineOf(body, ingredientByName(body, "зелень").ingredientId);
    expect(herbs?.allergenRisk.warningReasons).toEqual(["composition_missing"]);
  });

  it("never offers a product that directly contains a selected allergen", async () => {
    const body = await withProfile({ allergens: ["gluten"], budgetPerDay: 500 }, async () => (await post(firstUser, { branchId: "vasylkivska" })).json() as Body);
    expect(body.matchedIngredients.map((line) => line.match?.providerProductId)).not.toContain("mock-chicken-breaded-400");
  });
});

describe("GET /api/meal-plans (US-5.6, US-5.7)", () => {
  const list = (userId: string | null, query = "") =>
    app.inject({ method: "GET", url: `/api/meal-plans${query}`, ...(userId ? { headers: cookie(userId) } : {}) });

  it("requires a session", async () => {
    expect((await list(null)).statusCode).toBe(401);
  });

  it("AC-US-5.6-01: a created plan appears in the own list without a separate save, newest first", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const items = (await list(firstUser)).json() as Array<{ mealPlanId: string; dishTitles: string[]; totalPrice: number; catalog: unknown }>;
    expect(items[0]?.mealPlanId).toBe(created.mealPlanId);
    expect(items[0]?.dishTitles).toEqual(created.dishes.map((dish) => dish.title));
    expect(items[0]?.totalPrice).toBe(created.summary.totalPrice);
    expect(items[0]?.catalog).toEqual({ provider: "mock", isDemoData: true });
  });

  it("AC-US-5.6-03: a failed planning attempt is not listed", async () => {
    const before = ((await list(firstUser)).json() as unknown[]).length;
    expect((await post(firstUser, { branchId: "nowhere" })).statusCode).toBe(400);
    expect(((await list(firstUser)).json() as unknown[]).length).toBe(before);
  });

  it("AC-US-5.7-02: an account without plans gets an empty list", async () => {
    const response = await list(secondUser);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });

  it("AC-US-5.7-03: never lists plans of another account", async () => {
    await post(firstUser, { branchId: "vasylkivska" });
    const items = (await list(secondUser)).json() as unknown[];
    expect(items).toEqual([]);
  });

  it("rotates dishes: three plans in a row with the same conditions share no dish", async () => {
    const titles: string[][] = [];
    for (let run = 0; run < 3; run += 1) {
      const body = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
      titles.push(body.dishes.map((dish) => dish.title));
    }
    expect(titles.flat()).toHaveLength(6);
    expect(new Set(titles.flat()).size).toBe(6);
  });

  it("rotates against the user's own plans only", async () => {
    const mine = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    plans.plans.forEach((plan) => { plan.userId = secondUser; });
    const afterOthers = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    expect(afterOthers.dishes.map((dish) => dish.title)).toEqual(mine.dishes.map((dish) => dish.title));
  });

  it("validates the limit", async () => {
    expect((await list(firstUser, "?limit=0")).statusCode).toBe(400);
    expect((await list(firstUser, "?limit=abc")).statusCode).toBe(400);
    await post(firstUser, { branchId: "vasylkivska" });
    await post(firstUser, { branchId: "vasylkivska" });
    expect(((await list(firstUser, "?limit=1")).json() as unknown[]).length).toBe(1);
  });
});

describe("POST /api/meal-plans/:id/recalculate (US-6.3)", () => {
  const replaceIn = async (body: Body, name: string, userId = firstUser) =>
    action(userId, body.mealPlanId, "recalculate", { ingredientId: ingredientByName(body, name).ingredientId, action: "replace" });

  it("AC-US-6.3-01: replaces a product, marks it and recalculates packages and totals", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const response = await replaceIn(created, "куряче філе");
    expect(response.statusCode).toBe(200);
    const body = response.json() as Body;
    const chicken = lineOf(body, ingredientByName(body, "куряче філе").ingredientId);
    expect(chicken?.replacementOf).toBe(lineOf(created, ingredientByName(created, "куряче філе").ingredientId)?.match?.providerProductId);
    expect(chicken?.match?.providerProductId).not.toBe(chicken?.replacementOf);
    const sum = body.shoppingList.items.reduce((total, item) => total + item.lineTotal, 0);
    expect(Math.round(sum * 100) / 100).toBe(body.summary.totalPrice);
    // the change is stored: GET returns the replaced plan
    const reread = await app.inject({ method: "GET", url: `/api/meal-plans/${created.mealPlanId}`, headers: cookie(firstUser) });
    expect(reread.json()).toEqual(body);
  });

  it("AC-US-6.3-02: a replacement with a direct allergen conflict is never chosen", async () => {
    const created = await withProfile({ allergens: ["gluten"] }, async () => (await post(firstUser, { branchId: "vasylkivska" })).json() as Body);
    const body = (await replaceIn(created, "куряче філе")).json() as Body;
    const chicken = lineOf(body, ingredientByName(body, "куряче філе").ingredientId);
    expect(chicken?.match?.providerProductId).not.toBe("mock-chicken-breaded-400");
    expect(chicken?.match).not.toBeNull();
  });

  it("chooses the cheapest acceptable product when no allergen is selected", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const body = (await replaceIn(created, "куряче філе")).json() as Body;
    expect(lineOf(body, ingredientByName(body, "куряче філе").ingredientId)?.match?.providerProductId).toBe("mock-chicken-breaded-400");
  });

  it("re-checks the plan's exclusions", async () => {
    const created = await withProfile({ allergens: ["gluten"], exclusions: ["стегн"] }, async () => (await post(firstUser, { branchId: "vasylkivska" })).json() as Body);
    const body = (await replaceIn(created, "куряче філе")).json() as Body;
    expect(lineOf(body, ingredientByName(body, "куряче філе").ingredientId)?.match?.name).toMatch(/індички/);
  });

  it("AC-US-6.3-03: without a valid replacement answers 404 and keeps the stored plan unchanged", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const response = await replaceIn(created, "зелень");
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("PRODUCT_NOT_FOUND");
    const reread = await app.inject({ method: "GET", url: `/api/meal-plans/${created.mealPlanId}`, headers: cookie(firstUser) });
    expect(reread.json()).toEqual(created);
  });

  it("validates the body, the ingredient and ownership", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const ingredientId = ingredientByName(created, "куряче філе").ingredientId;
    expect((await action(null, created.mealPlanId, "recalculate", { ingredientId, action: "replace" })).statusCode).toBe(401);
    for (const payload of [{}, { ingredientId, action: "remove" }, { ingredientId: "x", action: "replace" }, { ingredientId, action: "replace", extra: 1 }]) {
      expect((await action(firstUser, created.mealPlanId, "recalculate", payload)).statusCode).toBe(400);
    }
    const foreign = await action(firstUser, created.mealPlanId, "recalculate", { ingredientId: "b6a1e2c4-2f1a-4c3e-9a8b-1d2e3f4a5b6c", action: "replace" });
    expect(foreign.statusCode).toBe(400);
    const otherUser = await action(secondUser, created.mealPlanId, "recalculate", { ingredientId, action: "replace" });
    expect(otherUser.statusCode).toBe(404);
    expect(otherUser.json().error.code).toBe("MEAL_PLAN_NOT_FOUND");
  });
});

describe("POST /api/meal-plans/:id/resize (US-5.8)", () => {
  it("scales every ingredient by +10% and recomputes whole packages without changing the recipe", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const response = await action(firstUser, created.mealPlanId, "resize", { direction: "larger" });
    expect(response.statusCode).toBe(200);
    const body = response.json() as Body;
    expect(body.portion.scale).toBe(1.1);
    expect(ingredientByName(body, "куряче філе").amount).toBe(Math.round(ingredientByName(created, "куряче філе").amount * 1.1 * 1000) / 1000);
    expect(body.dishes.map((dish) => [dish.title, dish.minutes])).toEqual(created.dishes.map((dish) => [dish.title, dish.minutes]));
    expect(body.summary.totalPrice).toBeGreaterThanOrEqual(created.summary.totalPrice);
    for (const item of body.shoppingList.items) expect(Number.isInteger(item.quantity)).toBe(true);
  });

  it("smaller then larger returns exactly to the original amounts", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    await action(firstUser, created.mealPlanId, "resize", { direction: "smaller" });
    const body = (await action(firstUser, created.mealPlanId, "resize", { direction: "larger" })).json() as Body;
    expect(body.portion.scale).toBe(1);
    expect(ingredientByName(body, "гречана крупа").amount).toBe(ingredientByName(created, "гречана крупа").amount);
    expect(body.summary.totalPrice).toBe(created.summary.totalPrice);
  });

  it("re-evaluates the budget after resizing (US-6.2)", async () => {
    const created = await withProfile({ budgetPerDay: 400 }, async () => (await post(firstUser, { branchId: "vasylkivska" })).json() as Body);
    let body = created;
    for (let press = 0; press < 10 && !body.summary.isOverBudget; press += 1) {
      body = (await action(firstUser, created.mealPlanId, "resize", { direction: "larger" })).json() as Body;
    }
    expect(body.summary.isOverBudget).toBe(true);
    expect(body.status).toBe("over_budget");
  });

  it("rejects going past the limit with 400 and keeps the plan (AC-US-5.8-03)", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    let last = created;
    for (let press = 0; press < 5; press += 1) last = (await action(firstUser, created.mealPlanId, "resize", { direction: "smaller" })).json() as Body;
    expect(last.portion.scale).toBe(0.5);
    expect(last.portion.canMakeSmaller).toBe(false);
    const response = await action(firstUser, created.mealPlanId, "resize", { direction: "smaller" });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.details).toMatchObject({ field: "direction", reason: "limit" });
    const reread = await app.inject({ method: "GET", url: `/api/meal-plans/${created.mealPlanId}`, headers: cookie(firstUser) });
    expect(reread.json()).toEqual(last);
  });

  it("validates the body and ownership", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    expect((await action(null, created.mealPlanId, "resize", { direction: "larger" })).statusCode).toBe(401);
    expect((await action(firstUser, created.mealPlanId, "resize", { direction: "huge" })).statusCode).toBe(400);
    expect((await action(firstUser, created.mealPlanId, "resize", { direction: "larger", factor: 2 })).statusCode).toBe(400);
    expect((await action(secondUser, created.mealPlanId, "resize", { direction: "larger" })).statusCode).toBe(404);
    expect((await action(firstUser, "not-a-uuid", "resize", { direction: "larger" })).statusCode).toBe(404);
  });

  it("AC-US-5.8-03: a storage failure answers 500 and the stored plan stays as it was", async () => {
    const repository = new MemoryPlans();
    const failing = Fastify({ logger: false });
    failing.register(mealPlansRoutes, {
      service: serviceWith(repository, catalog),
      profiles: new ProfileService(new MemoryProfiles(new Map([[firstUser, profile(firstUser)]]))),
      resolveUserId: async (request) => readSession(request, secret),
    });
    const created = (await failing.inject({ method: "POST", url: "/api/meal-plans", headers: cookie(firstUser), payload: { branchId: "vasylkivska" } })).json() as Body;
    repository.update = async () => {
      throw new Error("write failed");
    };
    const response = await failing.inject({ method: "POST", url: `/api/meal-plans/${created.mealPlanId}/resize`, headers: cookie(firstUser), payload: { direction: "larger" } });
    expect(response.statusCode).toBe(500);
    expect(repository.plans.get(created.mealPlanId)?.portionScale).toBe(1);
    await failing.close();
  });
});

describe("review regressions", () => {
  it("replacement respects an allergen the user added after planning (and the response warns about it)", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const ingredientId = ingredientByName(created, "куряче філе").ingredientId;
    const body = await withProfile({ allergens: ["gluten"] }, async () =>
      (await action(firstUser, created.mealPlanId, "recalculate", { ingredientId, action: "replace" })).json() as Body & { allergens: string[] },
    );
    expect(lineOf(body, ingredientId)?.match?.providerProductId).not.toBe("mock-chicken-breaded-400");
    expect(body.allergens).toContain("gluten");
  });

  it("two concurrent resizes are both applied (no lost update)", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    await Promise.all([
      action(firstUser, created.mealPlanId, "resize", { direction: "larger" }),
      action(firstUser, created.mealPlanId, "resize", { direction: "larger" }),
    ]);
    const reread = (await app.inject({ method: "GET", url: `/api/meal-plans/${created.mealPlanId}`, headers: cookie(firstUser) })).json() as Body;
    expect(reread.portion.scale).toBe(1.2);
  });

  it("replacing back to the original product is no longer marked as a substitution", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const ingredientId = ingredientByName(created, "куряче філе").ingredientId;
    const original = lineOf(created, ingredientId)?.match?.providerProductId;
    let body = created;
    for (let press = 0; press < 6; press += 1) {
      const response = await action(firstUser, created.mealPlanId, "recalculate", { ingredientId, action: "replace" });
      if (response.statusCode !== 200) break;
      body = response.json() as Body;
      const line = lineOf(body, ingredientId);
      expect(line?.replacementOf).not.toBe(line?.match?.providerProductId);
      if (line?.match?.providerProductId === original) {
        expect(line?.replacementOf).toBeNull();
        break;
      }
    }
  });
});

describe("DELETE /api/meal-plans/:id", () => {
  const remove = (userId: string | null, id: string) =>
    app.inject({ method: "DELETE", url: `/api/meal-plans/${id}`, ...(userId ? { headers: cookie(userId) } : {}) });

  it("deletes the own plan: 204, then it is gone from GET and from the list", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json();
    const response = await remove(firstUser, created.mealPlanId);
    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect((await app.inject({ method: "GET", url: `/api/meal-plans/${created.mealPlanId}`, headers: cookie(firstUser) })).statusCode).toBe(404);
    const listed = (await app.inject({ method: "GET", url: "/api/meal-plans", headers: cookie(firstUser) })).json() as Array<{ mealPlanId: string }>;
    expect(listed.some((item) => item.mealPlanId === created.mealPlanId)).toBe(false);
    expect((await remove(firstUser, created.mealPlanId)).statusCode).toBe(404);
  });

  it("requires a session and never deletes a plan of another user", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json();
    expect((await remove(null, created.mealPlanId)).statusCode).toBe(401);
    const foreign = await remove(secondUser, created.mealPlanId);
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json().error.code).toBe("MEAL_PLAN_NOT_FOUND");
    expect((await remove(firstUser, "not-a-uuid")).statusCode).toBe(404);
    expect(plans.plans.has(created.mealPlanId)).toBe(true);
  });
});

describe("GET /api/meal-plans/:id/products/:productId", () => {
  const card = (userId: string | null, id: string, productId: string) =>
    app.inject({
      method: "GET",
      url: `/api/meal-plans/${id}/products/${encodeURIComponent(productId)}`,
      ...(userId ? { headers: cookie(userId) } : {}),
    });

  it("returns live store data of a plan product at the plan's branch", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const item = created.shoppingList.items[0];
    if (!item) throw new Error("expected a shopping list item");
    const response = await card(firstUser, created.mealPlanId, item.providerProductId);
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.providerProductId).toBe(item.providerProductId);
    expect(body.name).toBe(item.name);
    expect(body.price).toBe(item.price);
    expect(body.inStock).toBe(true);
    expect(body.branch.branchId).toBe("vasylkivska");
    expect(typeof body.branch.displayName).toBe("string");
    expect(body.catalog).toEqual({ provider: "mock", isDemoData: true });
    // The demo catalog has no photos or stock counts: they are null, never invented.
    expect(body.imageUrl).toBeNull();
    expect(body.stock).toBeNull();
  });

  it("rejects products that are not part of the plan, foreign plans and missing sessions", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const item = created.shoppingList.items[0];
    if (!item) throw new Error("expected a shopping list item");
    const outside = await card(firstUser, created.mealPlanId, "mock-turkey-fillet-450");
    expect(outside.statusCode).toBe(404);
    expect(outside.json().error.code).toBe("PRODUCT_NOT_FOUND");
    const foreign = await card(secondUser, created.mealPlanId, item.providerProductId);
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json().error.code).toBe("MEAL_PLAN_NOT_FOUND");
    expect((await card(null, created.mealPlanId, item.providerProductId)).statusCode).toBe(401);
  });

  it("shows a product the branch no longer offers from the plan data as not in stock", async () => {
    const created = (await post(firstUser, { branchId: "vasylkivska" })).json() as Body;
    const stored = plans.plans.get(created.mealPlanId);
    const line = stored?.lines.find((candidate) => candidate.product);
    if (!stored || !line?.product) throw new Error("expected a matched line");
    line.product = { ...line.product, providerProductId: "mock-gone-1" };
    await plans.save(stored);
    const response = await card(firstUser, created.mealPlanId, "mock-gone-1");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ providerProductId: "mock-gone-1", inStock: false, stock: null, imageUrl: null });
  });
});

describe("dish replacement (US-5.1)", () => {
  const created = async () => {
    const response = await post(firstUser, { branchId: "vasylkivska" });
    expect(response.statusCode).toBe(201);
    return response.json() as { mealPlanId: string; dishes: Array<{ dishId: string; title: string }>; shoppingList: { items: Array<{ lineTotal: number }> }; summary: { totalPrice: number } };
  };
  const alternatives = (planId: string, dishId: string, userId = firstUser) =>
    app.inject({ method: "GET", url: `/api/meal-plans/${planId}/dishes/${dishId}/alternatives`, headers: cookie(userId) });
  const replace = (planId: string, dishId: string, payload: unknown, userId = firstUser) =>
    app.inject({ method: "POST", url: `/api/meal-plans/${planId}/dishes/${dishId}/replace`, headers: cookie(userId), payload: payload as object });

  it("lists up to three other recipes that fit, with their whole-package cost", async () => {
    const plan = await created();
    const dish = plan.dishes[0];
    if (!dish) throw new Error("plan has no dishes");
    const response = await alternatives(plan.mealPlanId, dish.dishId);
    expect(response.statusCode).toBe(200);
    const body = response.json() as { alternatives: Array<{ recipeId: string; title: string; estimatedCost: number }> };
    expect(body.alternatives.length).toBeGreaterThan(0);
    expect(body.alternatives.length).toBeLessThanOrEqual(3);
    const inPlan = new Set(plan.dishes.map((item) => item.title));
    for (const alternative of body.alternatives) {
      expect(inPlan.has(alternative.title)).toBe(false);
      expect(alternative.estimatedCost).toBeGreaterThan(0);
    }
  });

  it("replaces the dish, recomputes the shopping list and stores the plan", async () => {
    const plan = await created();
    const dish = plan.dishes[0];
    if (!dish) throw new Error("plan has no dishes");
    const [choice] = (await alternatives(plan.mealPlanId, dish.dishId)).json().alternatives as Array<{ recipeId: string; title: string }>;
    if (!choice) throw new Error("no alternatives");
    const response = await replace(plan.mealPlanId, dish.dishId, { recipeId: choice.recipeId });
    expect(response.statusCode).toBe(200);
    const updated = response.json() as typeof plan;
    expect(updated.dishes.map((item) => item.title)).toContain(choice.title);
    expect(updated.dishes.map((item) => item.title)).not.toContain(dish.title);
    expect(updated.dishes).toHaveLength(plan.dishes.length);
    const lineSum = updated.shoppingList.items.reduce((sum, item) => sum + Math.round(item.lineTotal * 100), 0) / 100;
    expect(updated.summary.totalPrice).toBeCloseTo(lineSum, 2);

    const reopened = await app.inject({ method: "GET", url: `/api/meal-plans/${plan.mealPlanId}`, headers: cookie(firstUser) });
    expect(reopened.json().dishes.map((item: { title: string }) => item.title)).toContain(choice.title);
  });

  it("keeps the plan unchanged for a recipe that does not fit, an unknown dish or another user's plan", async () => {
    const plan = await created();
    const dish = plan.dishes[0];
    if (!dish) throw new Error("plan has no dishes");
    const unfit = await replace(plan.mealPlanId, dish.dishId, { recipeId: "no-such-recipe" });
    expect(unfit.statusCode).toBe(422);
    expect(unfit.json().error.code).toBe("NO_MATCHING_DISHES");

    const unknownDish = await replace(plan.mealPlanId, "00000000-0000-4000-8000-000000000000", { recipeId: "x" });
    expect(unknownDish.statusCode).toBe(400);
    expect(unknownDish.json().error.details).toEqual({ field: "dishId" });

    const invalid = await replace(plan.mealPlanId, dish.dishId, { recipeId: "" });
    expect(invalid.statusCode).toBe(400);

    const foreign = await alternatives(plan.mealPlanId, dish.dishId, secondUser);
    expect(foreign.statusCode).toBe(404);

    const reopened = await app.inject({ method: "GET", url: `/api/meal-plans/${plan.mealPlanId}`, headers: cookie(firstUser) });
    expect(reopened.json().dishes.map((item: { title: string }) => item.title)).toEqual(plan.dishes.map((item) => item.title));
  });
});

describe("POST /api/meal-plans/:id/cart/confirm (Safe-Write)", () => {
  const confirm = (id: string, payload: unknown, userId = firstUser) =>
    app.inject({ method: "POST", url: `/api/meal-plans/${id}/cart/confirm`, headers: cookie(userId), payload: payload as object });

  it("refuses to write without the literal confirmation", async () => {
    const plan = (await post(firstUser, { branchId: "vasylkivska" })).json() as { mealPlanId: string };
    for (const payload of [{}, { confirmed: false }, { confirmed: "true" }, { confirmed: true, extra: 1 }]) {
      const response = await confirm(plan.mealPlanId, payload);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.details).toEqual({ field: "confirmed" });
    }
  });

  it("puts the plan's whole packages into the demo cart with re-read prices", async () => {
    const plan = (await post(firstUser, { branchId: "vasylkivska" })).json() as {
      mealPlanId: string; shoppingList: { items: Array<{ providerProductId: string; quantity: number }> }; summary: { totalPrice: number };
    };
    const response = await confirm(plan.mealPlanId, { confirmed: true });
    expect(response.statusCode).toBe(200);
    const cart = response.json() as { cartId: string; items: Array<{ providerProductId: string; quantity: number }>; totalPrice: number; warnings: string[] };
    expect(cart.cartId).toMatch(/^demo-cart-/);
    expect(cart.items.map(({ providerProductId, quantity }) => ({ providerProductId, quantity })))
      .toEqual(plan.shoppingList.items.map(({ providerProductId, quantity }) => ({ providerProductId, quantity })));
    expect(cart.totalPrice).toBeCloseTo(plan.summary.totalPrice, 2);
    expect(cart.warnings).toEqual([]);
  });

  it("does not reveal or write another user's plan", async () => {
    const plan = (await post(firstUser, { branchId: "vasylkivska" })).json() as { mealPlanId: string };
    const response = await confirm(plan.mealPlanId, { confirmed: true }, secondUser);
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("MEAL_PLAN_NOT_FOUND");
  });
});
