// Maps the planning wizard form (Ukrainian labels) onto the saved profile that POST /api/meal-plans reads.
// Anthropometrics come from the existing profile; only the conditions edited in the wizard are overwritten.
// profileToFormFields goes the other way, so the wizard starts from the user's saved settings.

import { preferenceAppliances, preferenceGoals } from "../preferences/demoPreferences.js";
import type { ProfileUpdate } from "../preferences/preferencesClient.js";
import { normalizeCookingTimeLimit } from "./demoData.js";
import type { Goal, MealPlanForm } from "./types.js";

export function parseExclusions(text: string): string[] {
  return text
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .map((item) => item.slice(0, 80));
}

export function formToProfileUpdate(form: MealPlanForm, base: ProfileUpdate): ProfileUpdate {
  const appliances = form.appliances.flatMap((label) => {
    const option = preferenceAppliances.find((candidate) => candidate.label === label);
    return option ? [option.value] : [];
  });
  const goal = preferenceGoals.find((candidate) => candidate.label === form.goal)?.value ?? base.goal;

  return {
    ...base,
    appliances,
    goal,
    budgetPerDay: form.budget,
    servings: form.servings,
    maxCookingMinutes: form.maxMinutes,
    allergens: [...form.allergens],
    exclusions: parseExclusions(form.exclusions),
  };
}

/** Wizard fields the profile already knows; the wizard starts from them instead of fixed demo values. */
export type ProfileFormFields = Pick<MealPlanForm, "appliances" | "budget" | "servings" | "maxMinutes" | "goal" | "allergens" | "exclusions">;

export function profileToFormFields(profile: ProfileUpdate): ProfileFormFields {
  return {
    appliances: preferenceAppliances.filter((option) => profile.appliances.includes(option.value)).map((option) => option.label),
    budget: profile.budgetPerDay,
    servings: profile.servings,
    maxMinutes: normalizeCookingTimeLimit(profile.maxCookingMinutes),
    goal: (preferenceGoals.find((option) => option.value === profile.goal)?.label ?? "Підтримання") as Goal,
    allergens: [...profile.allergens],
    exclusions: profile.exclusions.join(", "),
  };
}
