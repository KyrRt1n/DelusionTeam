import { validateExclusionCandidate } from "../preferences/validation.js";
import type { MealPlanForm } from "./types.js";

export type MealPlanConditionsErrors = Partial<Record<"appliances" | "budget", string>>;

export function addMealPlanExclusion(current: string[], candidate: string) {
  const error = validateExclusionCandidate(candidate, current);
  return { value: error ? current : [...current, candidate.trim()], error };
}

export function validateMealPlanConditions(
  values: Pick<MealPlanForm, "appliances" | "budget">,
): MealPlanConditionsErrors {
  const errors: MealPlanConditionsErrors = {};

  if (values.appliances.length === 0) {
    errors.appliances = "Оберіть хоча б один кухонний прилад";
  }

  if (!Number.isFinite(values.budget) || values.budget <= 0) {
    errors.budget = "Вкажіть бюджет, більший за 0 грн";
  } else if (values.budget > 100_000) {
    errors.budget = "Бюджет не може перевищувати 100 000 грн";
  } else if (values.budget !== Number(values.budget.toFixed(2))) {
    errors.budget = "Вкажіть бюджет з точністю до копійок";
  }

  return errors;
}
