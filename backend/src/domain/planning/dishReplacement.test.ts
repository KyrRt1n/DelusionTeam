import { describe, expect, it } from "vitest";

import { alternativeRecipes, DishNotInPlanError, findDish, replacementConstraints, swapDish } from "./dishReplacement.js";
import { MealPlanner } from "./MealPlanner.js";
import type { MatchedLine, PlannedDish, RecipeTemplate, StoredMealPlan } from "./types.js";
import type { UserProfile } from "../profile/types.js";

const recipe = (id: string, overrides: Partial<RecipeTemplate> = {}): RecipeTemplate => ({
  id, title: id, mealSlot: "dinner", requiredAppliances: ["stove"], minutes: 20,
  ingredients: [{ canonicalName: "рис", amountPerServing: 80, unit: "g" }], steps: ["Зваріть рис."], containsAllergens: [], ...overrides,
});
const dish = (dishId: string, title: string, ingredientId: string): PlannedDish => ({
  dishId, title, mealSlot: "dinner", requiredAppliances: ["stove"], minutes: 20, steps: [], containsAllergens: [], attribution: null,
  ingredients: [{ ingredientId, canonicalName: "рис", amount: 160, unit: "g", optional: false }],
});
const line = (dishId: string, ingredientId: string): MatchedLine => ({ dishId, ingredientId, product: null, quantity: 0, replacementOf: null });

const plan = {
  dishes: [dish("d1", "Плов", "i1"), dish("d2", "Каша", "i2")],
  lines: [line("d1", "i1"), line("d2", "i2")],
  allergens: ["eggs"], exclusions: ["гриби"], servings: 2, portionScale: 1,
} as unknown as StoredMealPlan;
const profile = { appliances: ["stove"], maxCookingMinutes: 30, allergens: ["peanuts"], exclusions: [] } as unknown as UserProfile;

describe("dish replacement (US-5.1)", () => {
  it("checks candidates against the plan's allergens and the user's current ones", () => {
    const constraints = replacementConstraints(plan, profile);
    expect(constraints.allergens).toEqual(["eggs", "peanuts"]);
    const library = [recipe("Плов"), recipe("Омлет", { containsAllergens: ["eggs"] }), recipe("Сатай", { containsAllergens: ["peanuts"] }), recipe("Рагу", { mealSlot: "lunch" }), recipe("Суп")];
    const titles = alternativeRecipes(plan, findDish(plan, "d1"), constraints, new MealPlanner(), library, []).map((item) => item.title);
    expect(titles).toEqual(["Суп", "Рагу"]);
  });

  it("swaps only the chosen dish and its lines", () => {
    const next = swapDish(plan, "d1", { dish: dish("d3", "Суп", "i3"), lines: [line("d3", "i3")] });
    expect(next.dishes.map((item) => item.title)).toEqual(["Суп", "Каша"]);
    expect(next.lines.map((item) => item.ingredientId)).toEqual(["i2", "i3"]);
    expect(() => findDish(plan, "nope")).toThrow(DishNotInPlanError);
  });
});
