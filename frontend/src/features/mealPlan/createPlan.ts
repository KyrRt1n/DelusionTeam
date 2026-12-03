// One user action "create plan": persist the wizard conditions, then ask the backend to plan.
// A 401 from either call surfaces as a MealPlanHttpError(401) so the UI can offer sign-in.

import { editableProfile, getPreferences, initialProfile, PreferencesHttpError, savePreferences } from "../preferences/preferencesClient.js";
import { createMealPlan, MealPlanHttpError, type MealPlanResult, type PlanningProgress } from "./mealPlanClient.js";
import { formToProfileUpdate } from "./planRequest.js";
import type { MealPlanForm } from "./types.js";

export type CreatePlanDeps = {
  getPreferences: typeof getPreferences;
  savePreferences: typeof savePreferences;
  createMealPlan: typeof createMealPlan;
};

const defaultDeps: CreatePlanDeps = { getPreferences, savePreferences, createMealPlan };

export async function createPlanFromForm(
  form: MealPlanForm, deps: CreatePlanDeps = defaultDeps, onProgress?: (progress: PlanningProgress) => void,
): Promise<MealPlanResult> {
  const current = await deps.getPreferences();
  if (current.status === "unauthorized") throw new MealPlanHttpError(401, "AUTH_EXPIRED", "create");
  const base = current.status === "ready" ? editableProfile(current.profile) : initialProfile;
  try {
    await deps.savePreferences(formToProfileUpdate(form, base));
  } catch (error) {
    if (error instanceof PreferencesHttpError && error.status === 401) throw new MealPlanHttpError(401, "AUTH_EXPIRED", "create");
    throw error;
  }
  return deps.createMealPlan(form.storeId, undefined, onProgress);
}
