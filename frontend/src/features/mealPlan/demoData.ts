import { preferenceAppliances } from "../preferences/demoPreferences.js";
import type { MealPlanForm } from "./types.js";

/** Every profile appliance, so each one prefilled from the profile is visible and removable in the wizard. */
export const applianceOptions: readonly string[] = preferenceAppliances.map((option) => option.label);
export const timeOptions = [
  { value: 15, label: "15 хв" },
  { value: 30, label: "30 хв" },
  { value: 45, label: "45 хв" },
  { value: 60, label: "До 1 години" },
  { value: 240, label: "Без обмежень", fullWidth: true },
] as const;

export function normalizeCookingTimeLimit(minutes: number): number {
  if (minutes <= 15) return 15;
  if (minutes <= 30) return 30;
  if (minutes <= 45) return 45;
  if (minutes <= 60) return 60;
  return 240;
}
export const progressLabels = ["Магазин", "Умови", "Обмеження", "Перевірка"] as const;
/** Same upper bound as the profile API (servings 1..12) in Settings and in the wizard. */
export const MAX_SERVINGS = 12;

export const initialMealPlanForm: MealPlanForm = {
  storeId: "",
  storeName: "",
  storeMeta: "",
  storeProvider: null,
  appliances: ["Плита"],
  budget: 250,
  servings: 2,
  maxMinutes: 30,
  goal: "Підтримання",
  priority: "Більше білка",
  allergens: ["peanuts"],
  exclusions: "Гриби",
  wish: "",
};

export const formatMoney = (value: number) => `${value.toFixed(2).replace(".", ",")} грн`;

