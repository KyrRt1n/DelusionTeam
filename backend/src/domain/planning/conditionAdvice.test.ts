import { describe, expect, it } from "vitest";

import { suggestRelaxations, type AdviceInput } from "./conditionAdvice.js";
import { MealPlanner, NoMatchingDishesError } from "./MealPlanner.js";
import type { RecipeTemplate } from "./types.js";

const recipe = (overrides: Partial<RecipeTemplate> & Pick<RecipeTemplate, "id" | "title">): RecipeTemplate => ({
  mealSlot: "dinner",
  requiredAppliances: ["stove"],
  minutes: 20,
  ingredients: [{ canonicalName: "рис", amountPerServing: 80, unit: "g" }],
  steps: ["Зваріть рис."],
  containsAllergens: [],
  ...overrides,
});

const input: AdviceInput = { appliances: ["microwave"], maxCookingMinutes: 15, allergens: [], exclusions: [] };

describe("suggestRelaxations (US-4.4)", () => {
  it("suggests the smallest time limit and the missing appliance that unlock recipes", () => {
    const recipes = [
      recipe({ id: "slow", title: "Плов", requiredAppliances: ["microwave"], minutes: 40 }),
      recipe({ id: "slower", title: "Рагу", requiredAppliances: ["microwave"], minutes: 60 }),
      recipe({ id: "stove", title: "Каша", requiredAppliances: ["stove"], minutes: 10 }),
    ];
    expect(suggestRelaxations(recipes, input)).toEqual([
      { kind: "increase_time", maxCookingMinutes: 40, recipeCount: 1 },
      { kind: "add_appliances", appliances: ["stove"], recipeCount: 1 },
    ]);
  });

  it("suggests dropping the exclusion that blocks the most recipes", () => {
    const recipes = [
      recipe({ id: "a", title: "Гриби з рисом", requiredAppliances: ["microwave"], minutes: 10, ingredients: [{ canonicalName: "гриби", amountPerServing: 50, unit: "g" }] }),
      recipe({ id: "b", title: "Грибний суп", requiredAppliances: ["microwave"], minutes: 10, ingredients: [{ canonicalName: "гриби", amountPerServing: 50, unit: "g" }] }),
      recipe({ id: "c", title: "Тунець", requiredAppliances: ["microwave"], minutes: 10, ingredients: [{ canonicalName: "тунець", amountPerServing: 50, unit: "g" }] }),
    ];
    expect(suggestRelaxations(recipes, { ...input, exclusions: ["тунець", "гриби"] })).toEqual([
      { kind: "remove_exclusion", exclusion: "гриби", recipeCount: 2 },
    ]);
  });

  it("never suggests relaxing an allergen", () => {
    const recipes = [recipe({ id: "eggs", title: "Омлет", requiredAppliances: ["microwave"], minutes: 10, containsAllergens: ["eggs"] })];
    expect(suggestRelaxations(recipes, { ...input, allergens: ["eggs"] })).toEqual([]);
  });

  it("does not count recipes blocked by an allergen as unlocked by another change", () => {
    // Found by mutation testing: advice that ignored allergens still passed the test above.
    const recipes = [
      recipe({ id: "eggs", title: "Омлет на плиті", requiredAppliances: ["stove"], minutes: 10, containsAllergens: ["eggs"] }),
      recipe({ id: "rice", title: "Рис на плиті", requiredAppliances: ["stove"], minutes: 10 }),
    ];
    expect(suggestRelaxations(recipes, { ...input, allergens: ["eggs"] })).toEqual([
      { kind: "add_appliances", appliances: ["stove"], recipeCount: 1 },
    ]);
  });

  it("points at another store when recipes already fit the conditions", () => {
    expect(suggestRelaxations([], input, 4)).toEqual([{ kind: "change_store", recipeCount: 4 }]);
  });

  it("attaches the advice to the planner's no-match error", () => {
    const planner = new MealPlanner([recipe({ id: "slow", title: "Плов", requiredAppliances: ["microwave"], minutes: 40 })]);
    try {
      planner.plan({ ...input, servings: 2 });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(NoMatchingDishesError);
      expect((error as NoMatchingDishesError).suggestions).toEqual([{ kind: "increase_time", maxCookingMinutes: 40, recipeCount: 1 }]);
    }
  });
});
