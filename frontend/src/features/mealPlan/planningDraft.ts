import { initialMealPlanForm } from "./demoData.js";
import type { ProfileFormFields } from "./planRequest.js";
import type { MealPlanForm } from "./types.js";
import { validateMealPlanConditions } from "./validation.js";

export type PlanningStep = 1 | 2 | 3 | 4;
export type PlanningDraft = { form: MealPlanForm; reachedStep: PlanningStep };

export function createPlanningDraft(): PlanningDraft {
  return { form: { ...initialMealPlanForm, appliances: [...initialMealPlanForm.appliances] }, reachedStep: 1 };
}

export function getAvailablePlanningStep(draft: PlanningDraft): PlanningStep {
  return Object.keys(validateMealPlanConditions(draft.form)).length > 0
    ? Math.min(draft.reachedStep, 2) as PlanningStep
    : draft.reachedStep;
}

/** A branch from GET /api/branches must be chosen before conditions and planning. */
export function hasSelectedStore(form: Pick<MealPlanForm, "storeId">): boolean {
  return form.storeId.trim().length > 0;
}

/**
 * Clears the chosen branch when the user's catalog switched (Silpo linked, disconnected or dropped):
 * POST /api/meal-plans would otherwise send a branch id the new catalog does not know.
 * Returns the same draft when nothing changes.
 */
export function clearStoreOnCatalogChange(draft: PlanningDraft, provider: "mock" | "silpo"): PlanningDraft {
  const { storeProvider } = draft.form;
  if (!hasSelectedStore(draft.form) || storeProvider === null || storeProvider === provider) return draft;
  return { reachedStep: 1, form: { ...draft.form, storeId: "", storeName: "", storeMeta: "", storeProvider: null } };
}

export function getNavigablePlanningStep(draft: PlanningDraft): PlanningStep {
  if (!hasSelectedStore(draft.form)) return 1;
  const frontier = Math.min(draft.reachedStep + 1, 4) as PlanningStep;
  return getAvailablePlanningStep({ ...draft, reachedStep: frontier });
}

export function reachPlanningStep(draft: PlanningDraft, step: PlanningStep): PlanningDraft {
  const requested = getAvailablePlanningStep({ ...draft, reachedStep: step });
  const reachedStep = Math.max(draft.reachedStep, requested) as PlanningStep;
  return reachedStep === draft.reachedStep ? draft : { ...draft, reachedStep };
}

/** Which saved profile the draft was filled from, and whether the user has edited those fields since. */
export type ProfilePrefill = { version: string | null; touched: boolean };

/** Wizard fields that mirror the saved profile; editing one keeps the wizard from being refilled. */
const PROFILE_FIELDS: ReadonlySet<keyof MealPlanForm> = new Set(["appliances", "budget", "servings", "maxMinutes", "goal", "allergens", "exclusions"]);

export const isProfileField = (key: keyof MealPlanForm): boolean => PROFILE_FIELDS.has(key);

/**
 * Fills the draft from the saved profile (version = its updatedAt). Returns null when nothing should change:
 * the user already edited those fields in this draft, or this profile version was applied already.
 */
export function prefillFromProfile(draft: PlanningDraft, prefill: ProfilePrefill, fields: ProfileFormFields, version: string): { draft: PlanningDraft; prefill: ProfilePrefill } | null {
  if (prefill.touched || prefill.version === version) return null;
  return {
    draft: { ...draft, form: { ...draft.form, ...fields, appliances: [...fields.appliances], allergens: [...fields.allergens] } },
    prefill: { version, touched: false },
  };
}

export function updatePlanningDraft<Key extends keyof MealPlanForm>(draft: PlanningDraft, key: Key, value: MealPlanForm[Key]): PlanningDraft {
  return { ...draft, form: { ...draft.form, [key]: value } };
}
