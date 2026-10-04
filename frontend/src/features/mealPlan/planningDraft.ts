import { initialMealPlanForm } from "./demoData.js";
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

export function reachPlanningStep(draft: PlanningDraft, step: PlanningStep): PlanningDraft {
  const requested = getAvailablePlanningStep({ ...draft, reachedStep: step });
  const reachedStep = Math.max(draft.reachedStep, requested) as PlanningStep;
  return reachedStep === draft.reachedStep ? draft : { ...draft, reachedStep };
}

export function updatePlanningDraft<Key extends keyof MealPlanForm>(draft: PlanningDraft, key: Key, value: MealPlanForm[Key]): PlanningDraft {
  return { ...draft, form: { ...draft.form, [key]: value } };
}
