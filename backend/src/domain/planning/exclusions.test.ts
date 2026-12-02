import { describe, expect, it } from "vitest";
import { MealPlanner } from "./MealPlanner.js";
import { matchesExclusion, normalizeExclusions } from "./exclusions.js";

const excludes = (exclusion: string, name: string) => matchesExclusion(name, normalizeExclusions([exclusion]));

describe("exclusions", () => {
  it("keeps the plain case-insensitive substring match", () => {
    expect(excludes("Стегн", "Курячі стегна")).toBe(true);
    expect(excludes("цибуля", "Рис з овочами")).toBe(false);
  });

  it("excludes the kinds of a general word: mushrooms", () => {
    for (const name of ["Гречка з печерицями та цибулею", "Гливи, тушковані в сметані", "Шампіньйони", "Опеньки мариновані"]) {
      expect(excludes("Гриби", name)).toBe(true);
    }
    expect(excludes("гриби", "Гречана крупа")).toBe(false);
  });

  it("excludes fish, seafood and meat by kind", () => {
    expect(excludes("риба", "Філе хека заморожене")).toBe(true);
    expect(excludes("Риба", "Тунець консервований")).toBe(true);
    expect(excludes("морепродукти", "Креветки варені")).toBe(true);
    expect(excludes("м'ясо", "Куряче філе")).toBe(true);
    expect(excludes("мʼясо", "Фарш свинячий")).toBe(true);
    expect(excludes("м'ясо", "Філе хека")).toBe(false);
  });

  it("matches other forms of a typed word", () => {
    expect(excludes("Банани", "Вівсянка з бананом на молоці")).toBe(true);
    expect(excludes("Банани", "банан")).toBe(true);
    expect(excludes("Огірок", "Салат з яйцем, огірками та помідорами")).toBe(true);
    expect(excludes("Яйце", "яйця курячі")).toBe(true);
    expect(excludes("Банани", "Рис з овочами")).toBe(false);
  });

  it("does not stem short words into the start of other words", () => {
    expect(excludes("Сало", "Салат з яйцем, огірками та помідорами")).toBe(false);
    expect(excludes("Сало", "Салат з тунцем і кукурудзою")).toBe(false);
    expect(excludes("Кава", "Кавун")).toBe(false);
    expect(excludes("Сало", "Сало солоне")).toBe(true);
    expect(excludes("Яйця", "Омлет з яйцем")).toBe(true);
  });

  it("excludes chicken for 'Курка' but keeps chicken eggs and turmeric", () => {
    for (const name of ["куряче філе", "Курячий суп з макаронами", "курячі стегна", "курячі крильця", "Рис з куркою та овочами", "Філе куряче охолоджене",
      "Куряче стегно охолоджене", "Гомілка куряча", "Курячі гомілки", "Печінка куряча", "Серце куряче", "Курячі серця"]) {
      expect(excludes("Курка", name)).toBe(true);
    }
    expect(excludes("курятина", "Куряче філе з гречкою")).toBe(true);
    expect(excludes("Курка", "яйця курячі")).toBe(false);
    expect(excludes("Курка", "Яйце куряче варене")).toBe(false);
    expect(excludes("Курка", "Рис з куркумою")).toBe(false);
  });

  it("lets the planner drop a mushroom dish for a 'Гриби' exclusion", () => {
    const recipe = (id: string, title: string, canonicalName: string) => ({
      id, title, mealSlot: "dinner" as const, requiredAppliances: ["stove" as const], minutes: 20,
      ingredients: [{ canonicalName, amountPerServing: 100, unit: "g" as const }], steps: ["Приготуйте."], containsAllergens: [],
    });
    const planner = new MealPlanner([recipe("a", "Гречка з печерицями", "печериці"), recipe("b", "Рис з овочами", "рис")], () => "id");
    const dishes = planner.plan({ appliances: ["stove"], maxCookingMinutes: 30, allergens: [], exclusions: ["Гриби"], servings: 1 });
    expect(dishes.map((dish) => dish.title)).toEqual(["Рис з овочами"]);
  });
});
