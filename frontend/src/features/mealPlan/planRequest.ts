import { preferenceAppliances } from "../preferences/demoPreferences.js";
import type { ProfileUpdate } from "../preferences/preferencesClient.js";
import type { MealPlanForm } from "./types.js";

type PlanningConditions = Pick<MealPlanForm, "appliances" | "budget" | "servings" | "maxMinutes" | "allergens" | "exclusions">;

export function profileToPlanningConditions(profile: ProfileUpdate): PlanningConditions {
  return {
    appliances: profile.appliances.flatMap((value) => {
      const option = preferenceAppliances.find((candidate) => candidate.value === value);
      return option ? [option.label] : [];
    }),
    budget: profile.budgetPerDay,
    servings: profile.servings,
    maxMinutes: profile.maxCookingMinutes,
    allergens: [...profile.allergens],
    exclusions: [...profile.exclusions],
  };
}

export function formToProfileUpdate(form: MealPlanForm, base: ProfileUpdate): ProfileUpdate {
  const appliances = form.appliances.flatMap((label) => {
    const option = preferenceAppliances.find((candidate) => candidate.label === label);
    return option ? [option.value] : [];
  });
  return {
    ...base,
    appliances,
    budgetPerDay: form.budget,
    servings: form.servings,
    maxCookingMinutes: form.maxMinutes,
    allergens: [...form.allergens],
    exclusions: [...form.exclusions],
  };
}

function sameItems<T>(left: readonly T[], right: readonly T[]): boolean {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

export function hasSavedPlanningConditions(form: PlanningConditions, profile: ProfileUpdate | null): boolean {
  if (!profile) return false;
  const saved = profileToPlanningConditions(profile);
  return form.budget === saved.budget
    && form.servings === saved.servings
    && form.maxMinutes === saved.maxMinutes
    && sameItems(form.appliances, saved.appliances)
    && sameItems(form.allergens, saved.allergens)
    && sameItems(form.exclusions, saved.exclusions);
}
