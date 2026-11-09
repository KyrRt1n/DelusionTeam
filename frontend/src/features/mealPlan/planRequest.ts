// Maps the planning wizard form (Ukrainian labels) onto the saved profile that POST /api/meal-plans reads.
// Anthropometrics come from the existing profile; only the conditions edited in the wizard are overwritten.

import { preferenceAppliances, preferenceGoals } from "../preferences/demoPreferences.js";
import type { ProfileUpdate } from "../preferences/preferencesClient.js";
import type { MealPlanForm } from "./types.js";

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
  const others = base.allergens.filter((allergen) => allergen !== "peanuts");

  return {
    ...base,
    appliances,
    goal,
    budgetPerDay: form.budget,
    servings: form.servings,
    maxCookingMinutes: form.maxMinutes,
    allergens: form.peanutExcluded ? [...others, "peanuts"] : others,
    exclusions: parseExclusions(form.exclusions),
  };
}
