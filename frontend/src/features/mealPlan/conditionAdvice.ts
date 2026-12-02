// US-4.4: advice that comes with 422 NO_MATCHING_DISHES (`error.details.suggestions`), validated at the boundary
// and turned into wording and a change of the wizard form. Allergens are never part of the advice.

import { preferenceAppliances } from "../preferences/demoPreferences.js";
import { applianceOptions, normalizeCookingTimeLimit } from "./demoData.js";
import { parseExclusions } from "./planRequest.js";
import type { MealPlanForm } from "./types.js";

type ApplianceValue = (typeof preferenceAppliances)[number]["value"];

export type ConditionSuggestion =
  | { kind: "increase_time"; maxCookingMinutes: number; recipeCount: number }
  | { kind: "add_appliances"; appliances: ApplianceValue[]; recipeCount: number }
  | { kind: "remove_exclusion"; exclusion: string; recipeCount: number }
  | { kind: "change_store"; recipeCount: number };

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0;
const isAppliance = (value: unknown): value is ApplianceValue => preferenceAppliances.some((option) => option.value === value);

/** Unknown or malformed entries are dropped instead of being shown. */
export function parseConditionSuggestions(details: Record<string, unknown> | null): ConditionSuggestion[] {
  const raw = details?.["suggestions"];
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): ConditionSuggestion[] => {
    if (!isRecord(item) || !isCount(item["recipeCount"])) return [];
    const recipeCount = item["recipeCount"];
    switch (item["kind"]) {
      case "increase_time":
        return isCount(item["maxCookingMinutes"]) ? [{ kind: "increase_time", maxCookingMinutes: item["maxCookingMinutes"], recipeCount }] : [];
      case "add_appliances": {
        const appliances = item["appliances"];
        return Array.isArray(appliances) && appliances.length > 0 && appliances.every(isAppliance) ? [{ kind: "add_appliances", appliances, recipeCount }] : [];
      }
      case "remove_exclusion":
        return typeof item["exclusion"] === "string" && item["exclusion"].trim() ? [{ kind: "remove_exclusion", exclusion: item["exclusion"], recipeCount }] : [];
      case "change_store":
        return [{ kind: "change_store", recipeCount }];
      default:
        return [];
    }
  });
}

const applianceLabel = (value: ApplianceValue) => preferenceAppliances.find((option) => option.value === value)?.label ?? value;
const recipes = (count: number) => {
  const tail = count % 10;
  const tens = count % 100;
  const word = tail === 1 && tens !== 11 ? "страва" : tail >= 2 && tail <= 4 && (tens < 12 || tens > 14) ? "страви" : "страв";
  return `${count} ${word}`;
};

export function describeSuggestion(suggestion: ConditionSuggestion): string {
  switch (suggestion.kind) {
    case "increase_time": {
      const minutes = normalizeCookingTimeLimit(suggestion.maxCookingMinutes);
      return `Дозвольте до ${minutes >= 240 ? "будь-якого часу" : `${minutes} хв`} на готування: стане доступно ${recipes(suggestion.recipeCount)}.`;
    }
    case "add_appliances":
      return `Додайте техніку «${suggestion.appliances.map(applianceLabel).join("», «")}»: стане доступно ${recipes(suggestion.recipeCount)}.`;
    case "remove_exclusion":
      return `Приберіть виключення «${suggestion.exclusion}»: стане доступно ${recipes(suggestion.recipeCount)}.`;
    case "change_store":
      return `Умовам відповідає ${recipes(suggestion.recipeCount)}, але в цьому магазині бракує потрібних товарів. Оберіть інший магазин.`;
  }
}

/**
 * The wizard form after applying the advice, or null when the wizard cannot express it (another store is picked
 * on its own step). The wizard shows every profile appliance, so appliance advice is applied here, not in Settings,
 * where the next "create plan" would overwrite it with the wizard's appliances.
 */
export function applySuggestion(form: MealPlanForm, suggestion: ConditionSuggestion): MealPlanForm | null {
  switch (suggestion.kind) {
    case "increase_time":
      return { ...form, maxMinutes: Math.max(form.maxMinutes, normalizeCookingTimeLimit(suggestion.maxCookingMinutes)) };
    case "add_appliances": {
      const labels = suggestion.appliances.map(applianceLabel);
      if (!labels.every((label) => applianceOptions.includes(label))) return null;
      return { ...form, appliances: [...form.appliances, ...labels.filter((label) => !form.appliances.includes(label))] };
    }
    case "remove_exclusion": {
      const target = suggestion.exclusion.trim().toLocaleLowerCase("uk");
      return { ...form, exclusions: parseExclusions(form.exclusions).filter((item) => item.toLocaleLowerCase("uk") !== target).join(", ") };
    }
    case "change_store":
      return null;
  }
}
