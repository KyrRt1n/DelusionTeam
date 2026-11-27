import { getPreferences } from "../preferences/preferencesClient.js";
import { createMealPlan, MealPlanHttpError, type MealPlanResult } from "./mealPlanClient.js";
import { hasSavedPlanningConditions } from "./planRequest.js";
import type { MealPlanForm } from "./types.js";

export class PlanConditionsChangedError extends Error {}

export type CreatePlanDeps = {
  getPreferences: typeof getPreferences;
  createMealPlan: typeof createMealPlan;
};

const defaultDeps: CreatePlanDeps = { getPreferences, createMealPlan };

export async function createPlanFromForm(form: MealPlanForm, deps: CreatePlanDeps = defaultDeps): Promise<MealPlanResult> {
  const current = await deps.getPreferences();
  if (current.status === "unauthorized") throw new MealPlanHttpError(401, "AUTH_EXPIRED", "create");
  // The API plans with the saved profile. Never replace conditions during a planning request.
  if (current.status !== "ready" || !hasSavedPlanningConditions(form, current.profile)) {
    throw new PlanConditionsChangedError("Saved planning conditions have changed");
  }
  return deps.createMealPlan(form.storeId);
}
