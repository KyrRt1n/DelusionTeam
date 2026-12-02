import { describe, expect, it } from "vitest";

import { applySuggestion, describeSuggestion, parseConditionSuggestions } from "./conditionAdvice.js";
import { initialMealPlanForm } from "./demoData.js";

const form = { ...initialMealPlanForm, appliances: ["Мікрохвильовка"], maxMinutes: 15, exclusions: "Гриби, тунець" };

describe("condition advice (US-4.4)", () => {
  it("reads only well-formed suggestions from the error details", () => {
    expect(parseConditionSuggestions({
      suggestions: [
        { kind: "increase_time", maxCookingMinutes: 40, recipeCount: 2 },
        { kind: "add_appliances", appliances: ["stove"], recipeCount: 3 },
        { kind: "add_appliances", appliances: ["teleporter"], recipeCount: 1 },
        { kind: "relax_allergen", allergen: "peanuts", recipeCount: 9 },
        { kind: "change_store", recipeCount: 0 },
      ],
    })).toEqual([
      { kind: "increase_time", maxCookingMinutes: 40, recipeCount: 2 },
      { kind: "add_appliances", appliances: ["stove"], recipeCount: 3 },
    ]);
    expect(parseConditionSuggestions(null)).toEqual([]);
  });

  it("words the advice with the time option and a Ukrainian plural", () => {
    expect(describeSuggestion({ kind: "increase_time", maxCookingMinutes: 40, recipeCount: 2 })).toBe("Дозвольте до 45 хв на готування: стане доступно 2 страви.");
    expect(describeSuggestion({ kind: "add_appliances", appliances: ["stove"], recipeCount: 5 })).toBe("Додайте техніку «Плита»: стане доступно 5 страв.");
    expect(describeSuggestion({ kind: "remove_exclusion", exclusion: "гриби", recipeCount: 1 })).toBe("Приберіть виключення «гриби»: стане доступно 1 страва.");
  });

  it("applies time, appliance and exclusion changes to the wizard form", () => {
    expect(applySuggestion(form, { kind: "increase_time", maxCookingMinutes: 40, recipeCount: 1 })?.maxMinutes).toBe(45);
    expect(applySuggestion(form, { kind: "add_appliances", appliances: ["stove"], recipeCount: 1 })?.appliances).toEqual(["Мікрохвильовка", "Плита"]);
    expect(applySuggestion(form, { kind: "remove_exclusion", exclusion: "гриби", recipeCount: 1 })?.exclusions).toBe("тунець");
  });

  it("leaves store changes to the store step", () => {
    expect(applySuggestion(form, { kind: "change_store", recipeCount: 3 })).toBeNull();
  });

  it("applies every profile appliance in the wizard, so a later save cannot undo a Settings change", () => {
    expect(applySuggestion(form, { kind: "add_appliances", appliances: ["slow_cooker", "air_fryer"], recipeCount: 1 })?.appliances).toEqual(["Мікрохвильовка", "Мультиварка", "Аерогриль"]);
  });
});
