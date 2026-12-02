import type { MealPlanForm } from "./types.js";

export type MealPlanConditionsErrors = Partial<Record<"appliances" | "budget", string>>;

/** Same separators as parseExclusions (planRequest.ts), so every chip is exactly one saved exclusion. */
export function parseMealPlanExclusions(value: string): string[] {
  return value.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
}

export function addMealPlanExclusion(current: string, candidate: string) {
  const candidates = parseMealPlanExclusions(candidate);
  const exclusions = parseMealPlanExclusions(current);
  const known = (item: string, list: string[]) => list.some((other) => other.toLocaleLowerCase("uk") === item.toLocaleLowerCase("uk"));

  if (candidates.length === 0) return { value: current, error: "Введіть назву продукту" };
  if (candidates.some((item) => item.length > 40)) return { value: current, error: "Назва має містити не більше 40 символів" };
  const added = candidates.filter((item, index) => !known(item, exclusions) && !known(item, candidates.slice(0, index)));
  if (added.length === 0) return { value: current, error: "Цей продукт уже додано" };

  return { value: [...exclusions, ...added].join(", "), error: "" };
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
