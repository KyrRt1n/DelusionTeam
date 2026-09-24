import { describe, expect, it } from "vitest";

import { ConstraintValidator } from "./ConstraintValidator.js";
import type { Dish, MealPlanDraft, PlanConstraints } from "./types.js";

const createDish = (
  requiredAppliances: Dish["requiredAppliances"],
  containsAllergens: Dish["containsAllergens"] = [],
  ingredients: Dish["ingredients"] = [],
): Dish => ({
  dishId: "dish-1",
  requiredAppliances,
  minutes: 30,
  ingredients,
  containsAllergens,
});

const createConstraints = (
  appliances: PlanConstraints["appliances"],
  allergens: PlanConstraints["allergens"] = [],
  exclusions: PlanConstraints["exclusions"] = [],
): PlanConstraints => ({
  appliances,
  allergens,
  exclusions,
});

describe("ConstraintValidator.validate", () => {
  const validator = new ConstraintValidator();

  it("returns safe and invalid dishes with all collected violations", () => {
    const draft: MealPlanDraft = {
      dishes: [
        { ...createDish(["stove"]), dishId: "safe-dish" },
        {
          ...createDish(["oven"], ["milk"]),
          dishId: "invalid-dish",
        },
      ],
    };

    const result = validator.validate(
      draft,
      createConstraints(["stove"], ["milk"]),
    );

    expect(result).toEqual([
      { dishId: "safe-dish", violations: [] },
      {
        dishId: "invalid-dish",
        violations: [
          {
            dishId: "invalid-dish",
            rule: "appliance",
            message: "Missing required appliances: oven",
          },
          {
            dishId: "invalid-dish",
            rule: "allergen",
            message: "Dish declares user allergens: milk",
          },
        ],
      },
    ]);
  });
});

describe("ConstraintValidator.checkAppliances", () => {
  const validator = new ConstraintValidator();

  it("allows a stove dish when the user has a stove", () => {
    const violations = validator.checkAppliances(
      createDish(["stove"]),
      createConstraints(["stove"]),
    );

    expect(violations).toEqual([]);
  });

  it("rejects an oven dish when the user only has a stove", () => {
    const violations = validator.checkAppliances(
      createDish(["oven"]),
      createConstraints(["stove"]),
    );

    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("appliance");
  });

  it("rejects a dish when only some required appliances are available", () => {
    const violations = validator.checkAppliances(
      createDish(["stove", "oven"]),
      createConstraints(["stove"]),
    );

    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("appliance");
  });
});

describe("ConstraintValidator.checkDeclaredAllergens", () => {
  const validator = new ConstraintValidator();

  it("rejects a dish that declares a user allergen", () => {
    const violations = validator.checkDeclaredAllergens(
      createDish([], ["tree_nuts"]),
      createConstraints([], ["tree_nuts"]),
    );

    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("allergen");
  });

  it("allows a dish that declares no user allergens", () => {
    const violations = validator.checkDeclaredAllergens(
      createDish([], ["tree_nuts"]),
      createConstraints([], ["milk"]),
    );

    expect(violations).toEqual([]);
  });

  it("allows any dish when the user has no allergens", () => {
    const violations = validator.checkDeclaredAllergens(
      createDish([], ["tree_nuts", "milk"]),
      createConstraints([]),
    );

    expect(violations).toEqual([]);
  });
});

describe("ConstraintValidator.checkExclusions", () => {
  const validator = new ConstraintValidator();

  it("rejects a dish containing an excluded ingredient", () => {
    const violations = validator.checkExclusions(
      createDish([], [], [
        { canonicalName: "mushrooms", amount: 200, unit: "g" },
      ]),
      createConstraints([], [], ["mushrooms"]),
    );

    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("exclusion");
  });

  it("allows a dish without excluded ingredients", () => {
    const violations = validator.checkExclusions(
      createDish([], [], [
        { canonicalName: "tomatoes", amount: 200, unit: "g" },
      ]),
      createConstraints([], [], ["mushrooms"]),
    );

    expect(violations).toEqual([]);
  });

  it("allows any dish when the user has no exclusions", () => {
    const violations = validator.checkExclusions(
      createDish([], [], [
        { canonicalName: "mushrooms", amount: 200, unit: "g" },
      ]),
      createConstraints([]),
    );

    expect(violations).toEqual([]);
  });
});
