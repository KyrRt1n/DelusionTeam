import { describe, expect, it, vi } from "vitest";

import { initialProfile, type UserProfile } from "../preferences/preferencesClient.js";
import { createPlanFromForm, PlanConditionsChangedError, type CreatePlanDeps } from "./createPlan.js";
import { formToProfileUpdate, hasSavedPlanningConditions, profileToPlanningConditions } from "./planRequest.js";
import { samplePlan } from "./testPlan.js";
import { initialMealPlanForm } from "./demoData.js";

const form = { ...initialMealPlanForm, appliances: ["Плита", "Мікрохвильовка"], budget: 400, servings: 3, maxMinutes: 45, allergens: ["gluten", "peanuts"] as const, exclusions: ["Гриби", "Рис"] };
const editedForm = { ...form, allergens: [...form.allergens] };

describe("formToProfileUpdate", () => {
  it("maps wizard labels onto API values and keeps the rest of the profile", () => {
    const base = { ...initialProfile, ageYears: 31, goal: "gain_muscle" as const, allergens: ["gluten" as const] };
    expect(formToProfileUpdate(editedForm, base)).toEqual({
      ...base,
      appliances: ["stove", "microwave"],
      goal: "gain_muscle",
      budgetPerDay: 400,
      servings: 3,
      maxCookingMinutes: 45,
      allergens: ["gluten", "peanuts"],
      exclusions: ["Гриби", "Рис"],
    });
  });

  it("writes the full allergen selection and drops unknown appliances", () => {
    const result = formToProfileUpdate({ ...editedForm, allergens: ["soy"], appliances: ["Плита", "Невідомо"] }, { ...initialProfile, allergens: ["peanuts"] });
    expect(result.allergens).toEqual(["soy"]);
    expect(result.appliances).toEqual(["stove"]);
  });

  it("round-trips saved conditions without changing non-preset limits or exclusion names", () => {
    const saved = { ...initialProfile, maxCookingMinutes: 27, exclusions: ["Сир, тертий"], allergens: ["eggs" as const] };
    const seeded = { ...initialMealPlanForm, ...profileToPlanningConditions(saved) };
    expect(formToProfileUpdate(seeded, saved)).toEqual(saved);
    expect(hasSavedPlanningConditions(seeded, saved)).toBe(true);
    expect(hasSavedPlanningConditions(editedForm, saved)).toBe(false);
  });
});

describe("createPlanFromForm", () => {
  const profile: UserProfile = { ...formToProfileUpdate(editedForm, initialProfile), userId: "11111111-1111-4111-8111-111111111111", updatedAt: "2026-11-01T00:00:00.000Z" };
  const deps = (overrides: Partial<CreatePlanDeps> = {}): CreatePlanDeps => ({
    getPreferences: vi.fn().mockResolvedValue({ status: "ready", profile }),
    createMealPlan: vi.fn().mockResolvedValue(samplePlan),
    ...overrides,
  });

  it("requests the chosen store's plan with the explicitly saved conditions", async () => {
    const d = deps();
    expect(await createPlanFromForm({ ...editedForm, storeId: "antonovycha" }, d)).toBe(samplePlan);
    expect(d.createMealPlan).toHaveBeenCalledWith("antonovycha");
  });

  it("requires review rather than silently creating a profile", async () => {
    const d = deps({ getPreferences: vi.fn().mockResolvedValue({ status: "missing" }) });
    await expect(createPlanFromForm(editedForm, d)).rejects.toThrow(PlanConditionsChangedError);
    expect(d.createMealPlan).not.toHaveBeenCalled();
  });

  it("reports 401 without sending anything when the user is signed out", async () => {
    const d = deps({ getPreferences: vi.fn().mockResolvedValue({ status: "unauthorized" }) });
    await expect(createPlanFromForm(editedForm, d)).rejects.toMatchObject({ status: 401 });
    expect(d.createMealPlan).not.toHaveBeenCalled();
  });

  it("requires a fresh confirmation when the server conditions differ", async () => {
    const d = deps();
    await expect(createPlanFromForm({ ...editedForm, budget: 200 }, d)).rejects.toThrow(PlanConditionsChangedError);
    expect(d.createMealPlan).not.toHaveBeenCalled();
  });
});
