import { describe, expect, it, vi } from "vitest";

import { initialProfile, PreferencesHttpError, type UserProfile } from "../preferences/preferencesClient.js";
import { createPlanFromForm, type CreatePlanDeps } from "./createPlan.js";
import { formToProfileUpdate, parseExclusions, profileToFormFields } from "./planRequest.js";
import { samplePlan } from "./testPlan.js";
import { initialMealPlanForm } from "./demoData.js";

const form = { ...initialMealPlanForm, appliances: ["Плита", "Мікрохвильовка"], budget: 400, servings: 3, maxMinutes: 45, goal: "Набір маси" as const, allergens: ["gluten" as const, "peanuts" as const], exclusions: "Гриби, Рис;  " };

describe("formToProfileUpdate", () => {
  it("maps wizard labels onto API values and keeps the rest of the profile", () => {
    const base = { ...initialProfile, ageYears: 31, allergens: ["gluten" as const] };
    expect(formToProfileUpdate(form, base)).toEqual({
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

  it("takes the allergens chosen in the wizard as they are and drops unknown appliances", () => {
    const result = formToProfileUpdate({ ...form, allergens: [], appliances: ["Плита", "Невідомо"] }, { ...initialProfile, allergens: ["peanuts"] });
    expect(result.allergens).toEqual([]);
    expect(result.appliances).toEqual(["stove"]);
  });

  it("is the inverse of profileToFormFields, so a wizard started from the profile saves it unchanged", () => {
    const profile = { ...initialProfile, appliances: ["stove" as const, "oven" as const], budgetPerDay: 320, servings: 4, maxCookingMinutes: 60,
      goal: "lose_weight" as const, allergens: ["soy" as const, "tree_nuts" as const], exclusions: ["Гриби", "Цибуля"] };
    const fields = profileToFormFields(profile);
    expect(fields).toEqual({ appliances: ["Плита", "Духовка"], budget: 320, servings: 4, maxMinutes: 60, goal: "Схуднення", allergens: ["soy", "tree_nuts"], exclusions: "Гриби, Цибуля" });
    expect(formToProfileUpdate({ ...initialMealPlanForm, ...fields }, profile)).toEqual(profile);
  });

  it("rounds a stored time that is not a wizard option up to the next option", () => {
    expect(profileToFormFields({ ...initialProfile, maxCookingMinutes: 40 }).maxMinutes).toBe(45);
  });

  it("splits and trims exclusions", () => {
    expect(parseExclusions(" a , b;\n c ,, ")).toEqual(["a", "b", "c"]);
    expect(parseExclusions("")).toEqual([]);
  });
});

describe("createPlanFromForm", () => {
  const profile: UserProfile = { ...initialProfile, userId: "11111111-1111-4111-8111-111111111111", updatedAt: "2026-11-01T00:00:00.000Z" };
  const deps = (overrides: Partial<CreatePlanDeps> = {}): CreatePlanDeps => ({
    getPreferences: vi.fn().mockResolvedValue({ status: "ready", profile }),
    savePreferences: vi.fn().mockResolvedValue(profile),
    createMealPlan: vi.fn().mockResolvedValue(samplePlan),
    ...overrides,
  });

  it("saves the conditions first, then requests the plan for the chosen store", async () => {
    const calls: string[] = [];
    const d = deps({
      savePreferences: vi.fn().mockImplementation(async () => { calls.push("save"); return profile; }),
      createMealPlan: vi.fn().mockImplementation(async () => { calls.push("create"); return samplePlan; }),
    });
    expect(await createPlanFromForm({ ...form, storeId: "antonovycha" }, d)).toBe(samplePlan);
    expect(calls).toEqual(["save", "create"]);
    expect(d.createMealPlan).toHaveBeenCalledWith("antonovycha", undefined, undefined);
    const saved = vi.mocked(d.savePreferences).mock.calls[0]?.[0];
    expect(saved).not.toHaveProperty("userId");
    expect(saved?.budgetPerDay).toBe(400);
  });

  it("starts from the demo profile when none is saved yet", async () => {
    const d = deps({ getPreferences: vi.fn().mockResolvedValue({ status: "missing" }) });
    await createPlanFromForm(form, d);
    expect(vi.mocked(d.savePreferences).mock.calls[0]?.[0].ageYears).toBe(initialProfile.ageYears);
  });

  it("reports 401 without sending anything when the user is signed out", async () => {
    const d = deps({ getPreferences: vi.fn().mockResolvedValue({ status: "unauthorized" }) });
    await expect(createPlanFromForm(form, d)).rejects.toMatchObject({ status: 401 });
    expect(d.savePreferences).not.toHaveBeenCalled();
    expect(d.createMealPlan).not.toHaveBeenCalled();
  });

  it("maps a 401 on save to the same error and never requests a plan", async () => {
    const d = deps({ savePreferences: vi.fn().mockRejectedValue(new PreferencesHttpError(401, "save")) });
    await expect(createPlanFromForm(form, d)).rejects.toMatchObject({ status: 401, code: "AUTH_EXPIRED" });
    expect(d.createMealPlan).not.toHaveBeenCalled();
  });
});
