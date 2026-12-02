import { describe, expect, it, vi } from "vitest";
import { MockCatalogAdapter } from "../../infra/catalog/MockCatalogAdapter.js";
import type { UserProfile } from "../profile/types.js";
import { createMealMenu, MAX_READY_ATTEMPTS, MAX_READY_CANDIDATES } from "./createMealMenu.js";
import { MealPlanner, NoMatchingDishesError } from "./MealPlanner.js";
import { InvalidRecipeDraftError, type CodexGeneration, type RecipeGenerator } from "./RecipeGenerator.js";
import { mentionedAppliances, recipeIdentity } from "./recipeIdentity.js";
import type { RecipeTemplate } from "./types.js";

const profile: UserProfile = {
  userId: "owner", appliances: ["stove"], maxCookingMinutes: 20, budgetPerDay: 650, servings: 2,
  allergens: [], exclusions: [], goal: "maintain", manualOverride: null, isDemoProfile: false,
  activityLevel: "light", ageYears: 25, sex: "unspecified", heightCm: 170, weightKg: 65,
  targetWeightKg: null, budgetLevel: null, goalFreeText: null, updatedAt: "2026-11-26T00:00:00Z",
};
const branch = "vasylkivska";
const catalog = new MockCatalogAdapter();
const mock = { catalog, provider: "mock", isDemoData: true } as const;
const template = (id: string, canonicalName: string, extra: Partial<RecipeTemplate> = {}): RecipeTemplate => ({
  id, title: `Страва — ${canonicalName}`, mealSlot: "dinner", requiredAppliances: ["stove"], minutes: 12,
  ingredients: [{ canonicalName, amountPerServing: 80, unit: "g" }],
  steps: ["Приготуйте на плиті до готовності."], containsAllergens: [], ...extra,
});
const rice = template("rice", "рис");
const potato = template("potato", "картопля");
const buckwheat = template("buckwheat", "гречана крупа");
const provenance = { modelId: "test-model", promptVersion: "test-version", cliVersion: "1.2.3" };

function setup(library: RecipeTemplate[] = []) {
  const generate = vi.fn<RecipeGenerator["generate"]>();
  const history = vi.fn().mockResolvedValue([]);
  const options = {
    loadRecipes: async () => library,
    generator: { ...provenance, generate },
    history,
    vocabulary: (branchId: string) => catalog.recipeVocabulary(branchId),
  };
  return { generate, history, options };
}

function response(...recipes: RecipeTemplate[]): CodexGeneration {
  return { recipes: recipes.map(({ id: _id, ...recipe }) => recipe), provenance };
}

describe("Cooksi menu creation", () => {
  it("recognizes a microwave oven as a single appliance", () => {
    expect(mentionedAppliances(["Розігрійте в мікрохвильовій печі.", "Скористайтеся microwave oven."])).toEqual(["microwave"]);
    expect(mentionedAppliances(["Розігрійте в духовці."])).toEqual(["oven"]);
  });

  it("uses built-in and confirmed recipes with either catalog and never calls Codex for a ready pair", async () => {
    const { options, generate, history } = setup([potato]);
    for (const context of [mock, { ...mock, provider: "silpo" as const }]) {
      const menu = await createMealMenu(profile, branch, context, new MealPlanner([rice]), options);
      expect(menu.dishes.map(({ title, source }) => ({ title, source }))).toEqual(
        [rice, potato].map(({ title }) => ({ title, source: "template" })),
      );
      expect(menu.generationAttempts).toBeUndefined();
    }
    expect(generate).not.toHaveBeenCalled();
    expect(history).not.toHaveBeenCalled();
  });

  it("skips a pair that exceeds the whole-package budget and tries another ready pair", async () => {
    const { options, generate } = setup();
    const pricey = template("fillet", "куряче філе", { mealSlot: "lunch" });
    const menu = await createMealMenu({ ...profile, budgetPerDay: 80 }, branch, mock, new MealPlanner([rice, pricey, potato]), options);
    expect(menu.dishes.map(({ title }) => title)).toEqual([rice.title, potato.title]);
    expect(menu.totalPrice).toBe(80);
    expect(generate).not.toHaveBeenCalled();
  });

  it("requests one dish when one is ready and two when none are ready", async () => {
    const { options, generate } = setup();
    generate.mockResolvedValueOnce(response(potato)).mockResolvedValueOnce(response(rice, potato));
    const mixed = await createMealMenu(profile, branch, mock, new MealPlanner([rice]), options);
    const generated = await createMealMenu(profile, branch, mock, new MealPlanner([]), options);
    expect(generate.mock.calls.map(([input]) => input.count)).toEqual([1, 2]);
    expect(mixed.dishes.map(({ source }) => source)).toEqual(["template", "codex"]);
    expect(generated.dishes.map(({ source }) => source)).toEqual(["codex", "codex"]);
  });

  it("rejects a renamed, reordered duplicate, keeps the other draft and replaces only the duplicate", async () => {
    const old = template("old", "рис", { minutes: 30, ingredients: [
      ...rice.ingredients, { canonicalName: "зелень", amountPerServing: 10, unit: "g", optional: true },
    ] });
    const duplicate = { ...old, title: "Нова назва", minutes: 11,
      ingredients: [...old.ingredients].reverse().map((ingredient) => ({
        ...ingredient, canonicalName: ingredient.canonicalName.toUpperCase(), amountPerServing: 25,
      })), steps: ["На плиті доведіть до готовності."] };
    const { options, generate } = setup([old]);
    generate.mockResolvedValueOnce(response(duplicate, potato)).mockResolvedValueOnce(response(buckwheat));
    const menu = await createMealMenu(profile, branch, mock, new MealPlanner([]), options);
    expect(menu.dishes.map(({ title }) => title)).toEqual([potato.title, buckwheat.title]);
    expect(menu.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["duplicates", "accepted"]);
    expect(generate.mock.calls.map(([input]) => input.count)).toEqual([2, 1]);
    expect(generate.mock.calls[1]?.[0].selected.map(({ title }) => title)).toEqual([potato.title]);
    expect(generate.mock.calls[1]?.[1]).toBe(generate.mock.calls[0]?.[1]);
  });

  it("compares against saved dishes and the other dishes from the same draft", async () => {
    const { options, generate, history } = setup();
    history.mockResolvedValue([recipeIdentity(rice, rice.steps)]);
    generate.mockResolvedValueOnce(response(potato, { ...potato, title: "Картопля, інша назва" }))
      .mockResolvedValueOnce(response(rice));
    // The second draft only repeats a saved dish, so the in-budget potato found first is kept.
    const menu = await createMealMenu(profile, branch, mock, new MealPlanner([]), options);
    expect(menu.dishes.map(({ title }) => title)).toEqual([potato.title]);
    expect(history).toHaveBeenCalledWith(profile.userId);
    expect(generate.mock.calls.map(([input]) => input.count)).toEqual([2, 1]);
  });

  it("falls back to a ready dish after the duplicate retry or an unavailable CLI", async () => {
    const { options, generate } = setup();
    generate.mockResolvedValue(response({ ...rice, title: "Інша страва" }));
    const exhausted = await createMealMenu(profile, branch, mock, new MealPlanner([rice]), options);
    expect(exhausted.dishes.map(({ source }) => source)).toEqual(["template"]);
    expect(exhausted.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["duplicates", "duplicates"]);
    expect(generate).toHaveBeenCalledTimes(2);

    generate.mockReset().mockRejectedValue(new Error("missing CLI"));
    const failed = await createMealMenu(profile, branch, mock, new MealPlanner([rice]), options);
    expect(failed.dishes.map(({ title }) => title)).toEqual([rice.title]);
    expect(failed.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["cli_failed"]);
    expect(generate).toHaveBeenCalledTimes(1);
    await expect(createMealMenu(profile, branch, mock, new MealPlanner([]), options)).rejects.toBeInstanceOf(NoMatchingDishesError);
  });

  it("uses Codex to complete missing dishes on Silpo and falls back to a ready dish if Codex fails", async () => {
    const { options, generate, history } = setup();
    generate.mockResolvedValueOnce(response(potato));
    const menu = await createMealMenu(profile, branch, { ...mock, provider: "silpo" }, new MealPlanner([rice]), options);
    expect(menu.dishes.map(({ source }) => source)).toEqual(["template", "codex"]);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(history).toHaveBeenCalledTimes(1);

    generate.mockReset().mockRejectedValueOnce(new Error("missing CLI"));
    const fallback = await createMealMenu(profile, branch, { ...mock, provider: "silpo" }, new MealPlanner([rice]), options);
    expect(fallback.dishes.map(({ source }) => source)).toEqual(["template"]);
    expect(fallback.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["cli_failed"]);
  });

  it.each([
    { ...potato, steps: ["Запечіть у духовці."] },
    { ...potato, minutes: 21 },
    { ...potato, ingredients: [{ canonicalName: "картопля", amountPerServing: 0.00001, unit: "g" as const }] },
    { ...potato, ingredients: [{ canonicalName: "картопля", amountPerServing: 20, unit: "pcs" as const }] },
    { ...potato, steps: ["Додайте гриби."] },
  ])("performs at most one targeted repair for an invalid draft %#", async (invalid) => {
    const { options, generate } = setup();
    generate.mockResolvedValue(response(invalid));
    const menu = await createMealMenu({ ...profile, exclusions: ["гриби"] }, branch, mock, new MealPlanner([rice]), options);
    expect(menu.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["draft_rejected", "draft_rejected"]);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[0]?.[0].repairFeedback).toBeUndefined();
    expect(generate.mock.calls[1]?.[0].repairFeedback?.reason).toBe("draft_rejected");
  });

  it("repairs a draft_rejected schema error once and does not retry a combined basket that exceeds budget", async () => {
    const { options, generate } = setup();
    generate
      .mockRejectedValueOnce(new InvalidRecipeDraftError())
      .mockResolvedValueOnce(response(potato))
      .mockResolvedValueOnce(response(template("fillet", "куряче філе")));
    const repaired = await createMealMenu(profile, branch, mock, new MealPlanner([rice]), options);
    const expensive = await createMealMenu({ ...profile, budgetPerDay: 70 }, branch, mock, new MealPlanner([rice]), options);
    expect(repaired.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["draft_rejected", "accepted"]);
    expect(repaired.dishes.map(({ title }) => title)).toEqual([rice.title, potato.title]);
    expect(expensive.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["plan_ineligible"]);
    expect(expensive.isOverBudget).toBe(false);
    expect(expensive.dishes.map(({ title }) => title)).toEqual([rice.title]);
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it("performs one targeted repair on a direct post-catalog allergen conflict and stops if it persists", async () => {
    const { options, generate } = setup();
    const hiddenGlutenCatalog = Object.assign(Object.create(Object.getPrototypeOf(catalog)), catalog, {
      getProductDetails: async (branchId: string, providerProductId: string) => {
        const details = await catalog.getProductDetails(branchId, providerProductId);
        if (providerProductId.includes("potato")) {
          return { ...details, composition: "картопля, пшеничне борошно" };
        }
        return details;
      },
      findReplacements: async () => [],
    });
    const customContext = { catalog: hiddenGlutenCatalog, provider: "mock", isDemoData: true } as const;

    // 1) Recovers on 2nd attempt when LLM replaces potato with buckwheat
    generate.mockResolvedValueOnce(response(potato)).mockResolvedValueOnce(response(buckwheat));
    const repaired = await createMealMenu(
      { ...profile, allergens: ["gluten"] },
      branch,
      customContext,
      new MealPlanner([rice]),
      options,
    );
    expect(repaired.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["plan_ineligible", "accepted"]);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1]?.[0].repairFeedback).toEqual({
      reason: "allergen_conflict",
      details: ["картопля"],
    });

    // 2) Stops after 1 repair if the direct allergen conflict remains
    generate.mockReset().mockResolvedValue(response(potato));
    const failed = await createMealMenu(
      { ...profile, allergens: ["gluten"] },
      branch,
      customContext,
      new MealPlanner([rice]),
      options,
    );
    expect(failed.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["plan_ineligible", "plan_ineligible"]);
    expect(failed.dishes.map(({ title }) => title)).toEqual([rice.title]);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("passes computed DailyNutritionTarget fields (and manualOverride when set) without PII to Codex", async () => {
    const { options, generate } = setup();
    generate.mockResolvedValue(response(rice, potato));
    await createMealMenu(profile, branch, mock, new MealPlanner([]), options);
    await createMealMenu(
      { ...profile, manualOverride: { kcal: 2100, proteinG: 150, fatG: 70, carbsG: 218 } },
      branch,
      mock,
      new MealPlanner([]),
      options,
    );

    const calculated = generate.mock.calls[0]?.[0].nutritionTargets;
    expect(calculated).toEqual({
      bmrKcal: 1509.5,
      tdeeKcal: 2075.6,
      targetKcal: 2075.6,
      targetProteinG: 142.7,
      targetFatG: 63.4,
      targetCarbsG: 233.5,
      toleranceRatio: 0.05,
      isManualOverride: false,
    });
    expect("userId" in (calculated ?? {})).toBe(false);
    expect("computedAt" in (calculated ?? {})).toBe(false);

    const overridden = generate.mock.calls[1]?.[0].nutritionTargets;
    expect(overridden).toEqual({
      bmrKcal: 1509.5,
      tdeeKcal: 2075.6,
      targetKcal: 2100,
      targetProteinG: 150,
      targetFatG: 70,
      targetCarbsG: 218,
      toleranceRatio: 0.05,
      isManualOverride: true,
    });
  });

  it("returns the cheapest over_budget pair on no-Codex when no ready dish fits the budget", async () => {
    const fillet = template("fillet", "куряче філе", { mealSlot: "lunch" });
    const menu = await createMealMenu(
      { ...profile, budgetPerDay: 20 },
      branch,
      { ...mock, provider: "silpo" },
      new MealPlanner([rice, fillet, potato]),
    );
    expect(menu.isOverBudget).toBe(true);
    expect(menu.dishes.map(({ title }) => title)).toEqual([rice.title, potato.title]);
    expect(menu.totalPrice).toBe(54);
  });

  it("returns an honest over_budget menu with Codex when nothing fits the budget", async () => {
    const { options, generate } = setup();
    const fillet = template("fillet", "куряче філе", { mealSlot: "lunch" });
    // Ready pair rice + fillet cheapens to 131.9 UAH; Codex returns cheaper buckwheat + potato = 54 UAH (still > budget 20)
    generate.mockResolvedValueOnce(response(buckwheat, potato));
    const codexCheaper = await createMealMenu(
      { ...profile, budgetPerDay: 20 },
      branch,
      mock,
      new MealPlanner([rice, fillet]),
      options,
    );
    expect(codexCheaper.isOverBudget).toBe(true);
    expect(codexCheaper.totalPrice).toBe(54);
    expect(codexCheaper.dishes.map(({ title }) => title)).toEqual([buckwheat.title, potato.title]);
    expect(codexCheaper.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["accepted"]);

    // Ready pair rice + potato cheapens to 54 UAH; Codex returns more expensive buckwheat + fillet (131.9 UAH) -> falls back to cheaper ready pair
    generate.mockResolvedValueOnce(response(buckwheat, fillet));
    const readyCheaper = await createMealMenu(
      { ...profile, budgetPerDay: 20 },
      branch,
      mock,
      new MealPlanner([rice, potato]),
      options,
    );
    expect(readyCheaper.isOverBudget).toBe(true);
    expect(readyCheaper.totalPrice).toBe(54);
    expect(readyCheaper.dishes.map(({ title }) => title)).toEqual([rice.title, potato.title]);
    expect(readyCheaper.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["plan_ineligible"]);
  });

  it("keeps an in-budget Codex dish when the other draft is a duplicate and the retry fails", async () => {
    const { options, generate } = setup([]);
    const fillet = template("fillet", "куряче філе", { mealSlot: "lunch" });
    generate.mockResolvedValueOnce(response(potato, fillet)).mockRejectedValueOnce(new Error("timeout"));
    const menu = await createMealMenu({ ...profile, budgetPerDay: 50 }, branch, mock, new MealPlanner([fillet]), options);
    expect(menu.dishes.map(({ title }) => title)).toEqual([potato.title]);
    expect(menu.isOverBudget).toBe(false);
    expect(menu.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["duplicates", "cli_failed"]);

    generate.mockReset().mockResolvedValueOnce(response(potato, rice)).mockRejectedValueOnce(new Error("timeout"));
    const empty = await createMealMenu({ ...profile, budgetPerDay: 50 }, branch, mock, new MealPlanner([]), {
      ...options, history: async () => [recipeIdentity(rice, rice.steps)],
    });
    expect(empty.dishes.map(({ title }) => title)).toEqual([potato.title]);
  });

  it("keeps an in-budget Codex dish when the retry adds an over-budget dish", async () => {
    const { options, generate } = setup([]);
    const fillet = template("fillet", "куряче філе", { mealSlot: "lunch" });
    generate.mockResolvedValueOnce(response(potato, rice)).mockResolvedValueOnce(response(fillet));
    const menu = await createMealMenu({ ...profile, budgetPerDay: 50 }, branch, mock, new MealPlanner([]), {
      ...options, history: async () => [recipeIdentity(rice, rice.steps)],
    });
    expect(menu.dishes.map(({ title }) => title)).toEqual([potato.title]);
    expect(menu.isOverBudget).toBe(false);
    expect(menu.generationAttempts?.map(({ outcome }) => outcome)).toEqual(["duplicates", "plan_ineligible"]);
  });

  it("still throws NoMatchingDishesError when no dishes match non-budget constraints", async () => {
    const { options } = setup();
    await expect(
      createMealMenu({ ...profile, appliances: ["kettle"] }, branch, mock, new MealPlanner([rice, potato]), options),
    ).rejects.toBeInstanceOf(NoMatchingDishesError);
  });
});

describe("ready recipe window", () => {
  // Same food, different titles: every candidate is matchable, so only the window decides what is tried.
  const many = Array.from({ length: MAX_READY_CANDIDATES + 4 }, (_, index) => template(`r${index}`, "рис", { title: `Рис ${index}` }));

  function counting() {
    const searched: string[][] = [];
    const counted = new Proxy(catalog, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver) as unknown;
        if (prop !== "searchProducts" || typeof value !== "function") return value;
        return (branchId: string, items: { canonicalName: string; ingredientId: string }[]) => {
          searched.push(items.map((item) => item.ingredientId));
          return (value as (...args: unknown[]) => unknown).call(target, branchId, items);
        };
      },
    });
    return { context: { ...mock, catalog: counted }, searched };
  }

  it("tries at most MAX_READY_ATTEMPTS ready recipes, so catalog calls do not grow with the library", async () => {
    const { context, searched } = counting();
    const poor = { ...profile, budgetPerDay: 1 };
    const library = [...many, ...many.map((recipe) => ({ ...recipe, id: `${recipe.id}-b`, title: `${recipe.title} б` }))];
    await createMealMenu(poor, branch, context, new MealPlanner([...library, ...library.map((recipe) => ({ ...recipe, id: `${recipe.id}-c`, title: `${recipe.title} в` }))]))
      .catch(() => undefined);
    expect(searched.length).toBeLessThanOrEqual(MAX_READY_ATTEMPTS);
  });

  // Recipes whose products the store lacks must not take the window's places.
  const missing = Array.from({ length: MAX_READY_CANDIDATES }, (_, index) => template(`m${index}`, `неіснуючий продукт ${index}`, {
    title: `Немає ${index}`, mealSlot: "lunch",
  }));

  it("does not let unmatched recipes fill the window before matchable ones", async () => {
    const menu = await createMealMenu(profile, branch, mock, new MealPlanner([...missing, rice, potato]));
    expect(menu.dishes.map(({ title }) => title)).toEqual([rice.title, potato.title]);
    expect(menu.isOverBudget).toBe(false);
  });

  it("bounds catalog calls even when most recipes cannot be matched", async () => {
    const { context, searched } = counting();
    const unmatched = Array.from({ length: MAX_READY_CANDIDATES * 5 }, (_, index) => template(`u${index}`, `неіснуючий продукт ${index}`, {
      title: `Немає ${index}`,
    }));
    await createMealMenu(profile, branch, context, new MealPlanner(unmatched)).catch(() => undefined);
    expect(searched.length).toBeLessThanOrEqual(MAX_READY_ATTEMPTS);
  });

  it("looks for an in-budget single past the pair window before returning an over-budget menu", async () => {
    const pricey = Array.from({ length: MAX_READY_CANDIDATES }, (_, index) => template(`p${index}`, "куряче філе", {
      title: `Філе ${index}`, mealSlot: index % 2 === 0 ? "lunch" : "dinner",
    }));
    const single = await createMealMenu(profile, branch, mock, new MealPlanner([rice]));
    const menu = await createMealMenu({ ...profile, budgetPerDay: single.totalPrice }, branch, mock, new MealPlanner([...pricey, rice]));
    expect(menu.dishes.map(({ title }) => title)).toEqual([rice.title]);
    expect(menu.isOverBudget).toBe(false);
  });

  it("moves the window with the history, so recipes past it are offered in later plans", async () => {
    const recent = many.slice(0, MAX_READY_CANDIDATES).map((recipe) => [recipe.title]);
    const menu = await createMealMenu(profile, branch, mock, new MealPlanner(many), undefined, recent);
    expect(menu.dishes.every((dish) => !recent.flat().includes(dish.title))).toBe(true);
  });
});
