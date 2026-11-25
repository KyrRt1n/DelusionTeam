import { describe, expect, it } from "vitest";
import { ConstraintValidator, type RecipeConstraints } from "./ConstraintValidator.js";
import type { RecipeTemplate } from "./types.js";

const recipe: RecipeTemplate = {
  id: "cheese",
  title: "Сирна закуска",
  mealSlot: "snack",
  requiredAppliances: ["stove", "oven"],
  minutes: 30,
  ingredients: [{ canonicalName: "СИР", amountPerServing: 100, unit: "g" }],
  steps: ["Приготувати інгредієнти"],
  containsAllergens: [],
};

const constraints: RecipeConstraints = {
  appliances: ["stove", "oven"],
  maxCookingMinutes: 30,
  allergens: [],
  exclusions: [],
};

describe("ConstraintValidator", () => {
  it("returns all violated rules so callers can explain rejection", () => {
    expect(new ConstraintValidator().validate(recipe, {
      appliances: ["stove"],
      maxCookingMinutes: 29,
      allergens: ["lactose"],
      exclusions: [" сирна "],
    })).toEqual(["appliance", "time", "allergen", "exclusion"]);
  });

  it("accepts a matching recipe without changing its data or constraints", () => {
    const originalRecipe = structuredClone(recipe);
    const originalConstraints = structuredClone(constraints);
    expect(new ConstraintValidator().validate(recipe, constraints)).toEqual([]);
    expect(recipe).toEqual(originalRecipe);
    expect(constraints).toEqual(originalConstraints);
  });
});
