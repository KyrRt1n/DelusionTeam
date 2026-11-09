import { preferenceAppliances } from "../preferences/demoPreferences.js";
import type { MealSlot, PlanUnit, ShoppingItem } from "./mealPlanClient.js";

const unitLabel: Record<PlanUnit, string> = { g: "г", kg: "кг", ml: "мл", l: "л", pcs: "шт" };
const slotLabel: Record<MealSlot, string> = { breakfast: "Сніданок", lunch: "Обід", dinner: "Вечеря", snack: "Перекус" };
const allergenLabel: Record<string, string> = {
  peanuts: "арахіс", tree_nuts: "горіхи", lactose: "лактоза", gluten: "глютен",
  seafood: "морепродукти", eggs: "яйця", soy: "соя", other: "інші алергени",
};

export function formatNumber(value: number): string {
  return String(Number(value.toFixed(3))).replace(".", ",");
}

export function formatAmount(amount: number, unit: PlanUnit): string {
  return `${formatNumber(amount)} ${unitLabel[unit]}`;
}

export const formatSlot = (slot: MealSlot): string => slotLabel[slot];
export const formatAllergen = (allergen: string): string => allergenLabel[allergen] ?? allergen;
export const formatAppliance = (value: string): string =>
  preferenceAppliances.find((option) => option.value === value)?.label ?? value;

/** "2 × 500 г · потрібно 750 г · залишок 250 г" — the whole-package breakdown of one purchase. */
export function describePurchase(item: ShoppingItem): string {
  return [
    `${item.quantity} × ${formatAmount(item.packageSize, item.packageUnit)}`,
    `потрібно ${formatAmount(item.requiredAmount, item.baseUnit)}`,
    `залишок ${formatAmount(item.leftoverAmount, item.baseUnit)}`,
  ].join(" · ");
}
