import { describe, expect, it } from "vitest";
import { MealPlanner, NoMatchingDishesError, type PlannerInput } from "./MealPlanner.js";
import { RECIPES } from "./recipes.js";
import type { RecipeTemplate } from "./types.js";

const cheeseRecipe: RecipeTemplate = {
  id: "cheese",
  title: "Закуска",
  mealSlot: "snack",
  requiredAppliances: ["stove"],
  minutes: 30,
  ingredients: [{ canonicalName: "сир", amountPerServing: 100, unit: "g" }],
  steps: ["Приготувати інгредієнти"],
  containsAllergens: [],
};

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
  it("filters an undeclared ingredient allergen and selects an alternative", () => {
    const syrup: RecipeTemplate = {
      ...cheeseRecipe,
      id: "syrup",
      title: "Сироп",
      ingredients: [{ canonicalName: "сироп", amountPerServing: 10, unit: "g" }],
    };
    const dishes = new MealPlanner([cheeseRecipe, syrup]).plan({ ...base, allergens: ["lactose"] });
    expect(dishes.map((dish) => dish.title)).toEqual(["Сироп"]);
  });

  it("throws when every recipe has an undeclared ingredient allergen", () => {
    expect(() => new MealPlanner([cheeseRecipe]).plan({ ...base, allergens: ["lactose"] }))
      .toThrow(NoMatchingDishesError);
  });

  it("accepts the time boundary and ingredient allergens when none are selected", () => {
    expect(new MealPlanner([cheeseRecipe]).plan(base)).toHaveLength(1);
  });

  it("blocks a declared allergen even without a dictionary match", () => {
    const recipe = { ...cheeseRecipe, containsAllergens: ["other" as const] };
    expect(() => new MealPlanner([recipe]).plan({ ...base, allergens: ["other"] }))
      .toThrow(NoMatchingDishesError);
    expect(new MealPlanner([cheeseRecipe]).plan({ ...base, allergens: ["other"] })).toHaveLength(1);
  });

  it("normalizes exclusions and checks the title even when ingredients do not match", () => {
    const recipe = { ...cheeseRecipe, title: "Грибна закуска" };
    expect(() => new MealPlanner([recipe]).plan({ ...base, exclusions: ["  ГРИБНА  "] }))
      .toThrow(NoMatchingDishesError);
    expect(new MealPlanner([recipe]).plan({ ...base, exclusions: [" "] })).toHaveLength(1);
  });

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

  it("puts dishes of recent plans last, so the same conditions give other dishes", () => {
    const first = planner().plan(base).map((dish) => dish.title);
    const second = planner().plan(base, [first]).map((dish) => dish.title);
    expect(second).toHaveLength(2);
    expect(second.some((title) => first.includes(title))).toBe(false);
  });

  it("is deterministic for the same input and history", () => {
    const recent = [["Куряче філе з гречкою та овочами"]];
    expect(planner().plan(base, recent).map((d) => d.title)).toEqual(planner().plan(base, recent).map((d) => d.title));
  });

  it("falls back to recent dishes instead of failing when nothing else is eligible", () => {
    const only = planner().plan({ ...base, appliances: ["slow_cooker"], maxCookingMinutes: 60 });
    const again = planner().plan({ ...base, appliances: ["slow_cooker"], maxCookingMinutes: 60 }, [only.map((d) => d.title)]);
    expect(again.map((d) => d.title)).toEqual(only.map((d) => d.title));
  });

  it("never brings back a recipe that the filters exclude, even when it is not recent", () => {
    const dishes = planner().plan({ ...base, allergens: ["eggs"] }, [["Вівсянка з бананом на молоці"]]);
    expect(dishes.every((dish) => !dish.title.includes("Омлет") && !dish.title.includes("Сирники"))).toBe(true);
  });

  it("cycles through every eligible recipe, including the ones at the end of the catalog", () => {
    const input = { ...base, appliances: ["stove", "microwave"] as PlannerInput["appliances"], maxCookingMinutes: 60 };
    const history: string[][] = [];
    const seen = new Set<string>();
    for (let run = 0; run < 20; run += 1) {
      const titles = planner().plan(input, history).map((dish) => dish.title);
      titles.forEach((title) => seen.add(title));
      history.unshift(titles);
    }
    // base has no allergens or exclusions, so appliances and time are the only filters
    const eligible = RECIPES.filter(
      (recipe) => recipe.requiredAppliances.every((appliance) => input.appliances.includes(appliance)) && recipe.minutes <= 60,
    ).map((recipe) => recipe.title);
    expect(eligible.filter((title) => !seen.has(title))).toEqual([]);
    expect(seen).toContain("Курячі крильця в соєво-медовому соусі");
  });

  it("offers the recipe used longest ago before more recent ones", () => {
    const [a, b] = planner().plan(base).map((dish) => dish.title);
    // every eligible title was used; the oldest plan holds the chicken dish, so it comes back first
    const all = RECIPES.map((recipe) => recipe.title);
    const dishes = planner().plan(base, [all.filter((title) => title !== a && title !== b), [a!, b!]]).map((d) => d.title);
    expect(dishes).toEqual([a, b]);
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

describe("MealPlanner recipe attribution", () => {
  const recipe = (id: string, attribution?: { name: string; url: string }) => ({
    id,
    title: `Страва ${id}`,
    mealSlot: id === "a" ? ("lunch" as const) : ("dinner" as const),
    requiredAppliances: ["stove" as const],
    minutes: 10,
    ingredients: [{ canonicalName: "картопля", amountPerServing: 100, unit: "g" as const }],
    steps: ["Зваріть."],
    containsAllergens: [],
    ...(attribution ? { attribution } : {}),
  });

  it("copies the original recipe link and leaves our own recipes without one", () => {
    const attribution = { name: "Євген Клопотенко", url: "https://klopotenko.com/x/" };
    const dishes = new MealPlanner([recipe("a", attribution), recipe("b")], () => "id").plan(base);
    expect(dishes.map((dish) => dish.attribution)).toEqual([attribution, null]);
    expect(dishes[0]!.attribution).not.toBe(attribution);
  });
});
