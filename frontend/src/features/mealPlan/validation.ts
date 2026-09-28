import type { MealPlanForm } from "./types.js";

export type MealPlanConditionsErrors = Partial<Record<"appliances" | "budget", string>>;

export function parseMealPlanExclusions(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export function addMealPlanExclusion(current: string, candidate: string) {
  const value = candidate.trim();
  const exclusions = parseMealPlanExclusions(current);

  if (!value) return { value: current, error: "Введіть назву продукту" };
  if (value.length > 40) return { value: current, error: "Назва має містити не більше 40 символів" };
  if (exclusions.some((item) => item.toLocaleLowerCase("uk") === value.toLocaleLowerCase("uk"))) {
    return { value: current, error: "Цей продукт уже додано" };
  }

  return { value: [...exclusions, value].join(", "), error: "" };
}

export function removeMealPlanExclusion(current: string, excludedItem: string): string {
  return parseMealPlanExclusions(current).filter((item) => item !== excludedItem).join(", ");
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
  }

  return errors;
}
