import { describe, expect, it } from "vitest";
import { MealPlanner, NoMatchingDishesError, type PlannerInput } from "./MealPlanner.js";

const base: PlannerInput = {
  appliances: ["stove"],
  maxCookingMinutes: 30,
  allergens: [],
  exclusions: [],
  servings: 2,
};

function planner(): MealPlanner {
  let counter = 0;
  return new MealPlanner(undefined, () => `id-${(counter += 1)}`);
}

describe("MealPlanner", () => {
  it("picks two dishes with different meal slots and scales amounts by servings", () => {
    const dishes = planner().plan(base);
    expect(dishes.map((dish) => dish.mealSlot)).toEqual(["dinner", "breakfast"]);
    const chicken = dishes[0]!.ingredients.find((ingredient) => ingredient.canonicalName === "куряче філе");
    expect(chicken).toMatchObject({ amount: 400, unit: "g", optional: false });
    expect(dishes[0]!.steps[0]).toMatchObject({ order: 1 });
  });

  it("only offers dishes whose appliances are all owned (strict subset)", () => {
    const dishes = planner().plan({ ...base, appliances: ["microwave"] });
    expect(dishes.length).toBeGreaterThan(0);
    for (const dish of dishes) expect(dish.requiredAppliances).toEqual(["microwave"]);
  });

  it("respects the cooking time limit", () => {
    const dishes = planner().plan({ ...base, appliances: ["stove", "oven"], maxCookingMinutes: 30 });
    for (const dish of dishes) expect(dish.minutes).toBeLessThanOrEqual(30);
  });

  it("drops dishes that contain a selected allergen", () => {
    const dishes = planner().plan({ ...base, allergens: ["eggs", "seafood"] });
    expect(dishes.map((dish) => dish.title)).not.toContain("Омлет з тунцем та зеленню");
  });

  it("drops dishes with an excluded ingredient, case-insensitively", () => {
    const dishes = planner().plan({ ...base, exclusions: ["  ГРЕЧАНА "] });
    expect(dishes.map((dish) => dish.title)).not.toContain("Куряче філе з гречкою та овочами");
  });

  it("throws a domain error when nothing matches", () => {
    expect(() => planner().plan({ ...base, appliances: ["kettle"] })).toThrow(NoMatchingDishesError);
  });

  it("returns one dish when only one is eligible", () => {
    // oven dishes: hake (35 min) and chicken thighs (45 min); a 40-minute limit leaves only the hake
    const dishes = planner().plan({ ...base, appliances: ["oven"], maxCookingMinutes: 40 });
    expect(dishes.map((dish) => dish.title)).toEqual(["Хек з овочами в духовці"]);
  });
});
