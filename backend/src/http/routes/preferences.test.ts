import Fastify from "fastify";
import { afterAll, describe, expect, it } from "vitest";
import { computeDailyNutritionTarget } from "../../domain/nutrition/NutritionCalculator.js";
import { ProfileService, type ProfileRepository } from "../../domain/profile/ProfileService.js";
import type { UserProfile } from "../../domain/profile/types.js";
import { createSession, readSession } from "../../infra/auth/session.js";
import { preferencesRoutes } from "./preferences.js";

const firstUser = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const secondUser = "d9f91a8c-cc3d-47c0-9c0b-5a0b335cf90f";
const secret = "test-secret-with-at-least-thirty-two-characters";
const firstCookie = `cooksi_session=${createSession(firstUser, secret)}`;
const secondCookie = `cooksi_session=${createSession(secondUser, secret)}`;
const input = {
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
  budgetPerDay: 300,
  budgetLevel: "balanced",
  servings: 2,
  maxCookingMinutes: 30,
  allergens: ["peanuts"],
  exclusions: ["mushrooms"],
  goalFreeText: null,
};

class MemoryRepository implements ProfileRepository {
  private readonly profiles = new Map<string, UserProfile>();

  async findByUserId(userId: string): Promise<UserProfile | null> {
    return this.profiles.get(userId) ?? null;
  }

  async save(profile: UserProfile): Promise<UserProfile> {
    this.profiles.set(profile.userId, profile);
    return profile;
  }
}

const app = Fastify();
app.register(preferencesRoutes, {
  service: new ProfileService(new MemoryRepository(), () => new Date("2026-09-25T12:00:00.000Z")),
  resolveUserId: async (request) => readSession(request, secret),
});

afterAll(async () => {
  await app.close();
});

describe("preferences API", () => {
  it("rejects requests without an authenticated user", async () => {
    const response = await app.inject({ method: "GET", url: "/api/preferences" });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe("AUTH_EXPIRED");
  });

  it("validates input and keeps profiles isolated by authenticated identity", async () => {
    const invalid = await app.inject({
      method: "PUT", url: "/api/preferences", headers: { cookie: firstCookie },
      payload: { ...input, budgetPerDay: -1 },
    });
    expect(invalid.statusCode).toBe(400);

    const saved = await app.inject({
      method: "PUT", url: "/api/preferences", headers: { cookie: firstCookie },
      payload: { ...input, userId: secondUser, updatedAt: "2000-01-01T00:00:00.000Z" },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().userId).toBe(firstUser);
    expect(saved.json().updatedAt).toBe("2026-09-25T12:00:00.000Z");

    const first = await app.inject({ method: "GET", url: "/api/preferences", headers: { cookie: firstCookie } });
    const second = await app.inject({ method: "GET", url: "/api/preferences", headers: { cookie: secondCookie } });
    expect(first.json().allergens).toEqual(["peanuts"]);
    expect(second.statusCode).toBe(404);
    expect(second.json().error.code).toBe("PROFILE_NOT_FOUND");
  });
});

describe("POST /api/preferences/nutrition-target", () => {
  const target = (payload: unknown, cookie: string | null = secondCookie) =>
    app.inject({ method: "POST", url: "/api/preferences/nutrition-target", ...(cookie ? { headers: { cookie } } : {}), payload: payload as object });

  it("computes the goal-based target of an unsaved draft with the planning code and stores nothing", async () => {
    const response = await target({ ...input, goal: "gain_muscle" });
    expect(response.statusCode).toBe(200);
    const expected = computeDailyNutritionTarget({ ...(input as unknown as UserProfile), goal: "gain_muscle", userId: secondUser, updatedAt: "" });
    expect(response.json()).toMatchObject({
      bmrKcal: expected.bmrKcal, tdeeKcal: expected.tdeeKcal, targetKcal: expected.targetKcal,
      targetProteinG: expected.targetProteinG, targetFatG: expected.targetFatG, targetCarbsG: expected.targetCarbsG,
      isManualOverride: false,
    });
    expect(response.json().targetKcal).toBeGreaterThan(response.json().tdeeKcal);
    const saved = await app.inject({ method: "GET", url: "/api/preferences", headers: { cookie: secondCookie } });
    expect(saved.statusCode).toBe(404);
  });

  it("returns a manual target as entered, rejects invalid drafts and anonymous calls", async () => {
    const manualOverride = { kcal: 2000, proteinG: 120, fatG: 60, carbsG: 245 };
    const manual = await target({ ...input, manualOverride });
    expect(manual.json()).toMatchObject({ targetKcal: 2000, targetProteinG: 120, targetFatG: 60, targetCarbsG: 245, isManualOverride: true });
    expect((await target({ ...input, weightKg: 10 })).statusCode).toBe(400);
    expect((await target(input, null)).statusCode).toBe(401);
  });
});
