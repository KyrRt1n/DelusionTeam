import { initialMealPlanForm } from "./demoData.js";
import { profileToPlanningConditions } from "./planRequest.js";
import type { ProfileUpdate } from "../preferences/preferencesClient.js";
import type { MealPlanForm } from "./types.js";
import { validateMealPlanConditions } from "./validation.js";

export type PlanningStep = 1 | 2 | 3 | 4;
export type PlanningDraft = { form: MealPlanForm; reachedStep: PlanningStep; preferencesInitialized?: true };

export function createPlanningDraft(): PlanningDraft {
  return { form: { ...initialMealPlanForm, appliances: [...initialMealPlanForm.appliances], allergens: [], exclusions: [] }, reachedStep: 1 };
}

export function initializePlanningConditions(draft: PlanningDraft, profile: ProfileUpdate): PlanningDraft {
  if (draft.preferencesInitialized) return draft;
  return {
    ...draft,
    preferencesInitialized: true,
    form: { ...draft.form, ...profileToPlanningConditions(profile) },
  };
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
  return { ...draft, reachedStep: 1, form: { ...draft.form, storeId: "", storeName: "", storeMeta: "", storeProvider: null } };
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

export function updatePlanningDraft<Key extends keyof MealPlanForm>(draft: PlanningDraft, key: Key, value: MealPlanForm[Key]): PlanningDraft {
  return { ...draft, form: { ...draft.form, [key]: value } };
}
