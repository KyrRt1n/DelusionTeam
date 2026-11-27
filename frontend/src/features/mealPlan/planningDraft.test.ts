import { describe, expect, it } from "vitest";

import { initialMealPlanForm } from "./demoData.js";
import { initialProfile } from "../preferences/preferencesClient.js";
import { clearStoreOnCatalogChange, createPlanningDraft as freshDraft, getAvailablePlanningStep, getNavigablePlanningStep, hasSelectedStore, initializePlanningConditions, reachPlanningStep, updatePlanningDraft } from "./planningDraft.js";

// A draft after the store step: the branch id comes from GET /api/branches.
const createPlanningDraft = () => {
  const draft = freshDraft();
  return { ...draft, form: { ...draft.form, storeId: "vasylkivska", storeName: "Сільпо", storeMeta: "" } };
};

describe("planning draft progress", () => {
  it("opens only the next step while valid defaults keep reached progress unchanged", () => {
    const draft = createPlanningDraft();
    expect(getAvailablePlanningStep(draft)).toBe(1);
    expect(getNavigablePlanningStep(draft)).toBe(2);
    expect(draft.reachedStep).toBe(1);
    expect(freshDraft().form).toEqual(initialMealPlanForm);
  });

  it.each([[1, 2], [2, 3], [3, 4], [4, 4]] as const)("opens the nearest frontier after reached step %i", (reached, frontier) => {
    const draft = reachPlanningStep(createPlanningDraft(), reached);
    expect(getNavigablePlanningStep(draft)).toBe(frontier);
    expect(getAvailablePlanningStep(draft)).toBe(reached);
  });

  it.each([
    [2, 1], [3, 1], [3, 2], [4, 1], [4, 2], [4, 3],
  ] as const)("keeps step %i and entered values available after returning to step %i", (reached, current) => {
    let draft = updatePlanningDraft(createPlanningDraft(), "budget", 475);
    draft = updatePlanningDraft(draft, "servings", 4);
    draft = updatePlanningDraft(draft, "allergens", ["seafood", "peanuts"]);
    draft = updatePlanningDraft(draft, "exclusions", ["Гриби", "оливки"]);
    for (const step of [2, 3, 4] as const) {
      if (step <= reached) draft = reachPlanningStep(draft, step);
    }

    const previousForm = draft.form;
    const returned = reachPlanningStep(draft, current);
    expect(getAvailablePlanningStep(returned)).toBe(reached);
    expect(getNavigablePlanningStep(returned)).toBe(Math.min(reached + 1, 4));
    expect(returned.form).toBe(previousForm);
    expect(returned.form).toMatchObject({ budget: 475, servings: 4, allergens: ["seafood", "peanuts"], exclusions: ["Гриби", "оливки"] });
  });

  it("makes the visited restrictions step available without opening review", () => {
    const conditions = reachPlanningStep(createPlanningDraft(), 2);
    const restrictions = updatePlanningDraft(reachPlanningStep(conditions, 3), "allergens", ["lactose"]);
    const store = reachPlanningStep(restrictions, 1);
    expect(getAvailablePlanningStep(store)).toBe(3);
    expect(store.form.allergens).toEqual(["lactose"]);
  });

  it.each([Number.NaN, 0, 100_001])("closes later steps after the budget becomes invalid: %s", (budget) => {
    const reviewed = reachPlanningStep(createPlanningDraft(), 4);
    const invalid = updatePlanningDraft(reviewed, "budget", budget);
    expect(getAvailablePlanningStep(invalid)).toBe(2);
    expect(getNavigablePlanningStep(invalid)).toBe(2);
    expect(invalid.reachedStep).toBe(4);
    expect(getAvailablePlanningStep(reachPlanningStep(invalid, 4))).toBe(2);
  });

  it("temporarily locks invalid conditions and restores reached steps after repair", () => {
    const filled = updatePlanningDraft(reachPlanningStep(createPlanningDraft(), 4), "exclusions", ["Рис"]);
    const invalid = updatePlanningDraft(filled, "appliances", []);
    const repaired = updatePlanningDraft(invalid, "appliances", ["Духовка"]);
    expect(getAvailablePlanningStep(invalid)).toBe(2);
    expect(getNavigablePlanningStep(invalid)).toBe(2);
    expect(invalid.reachedStep).toBe(4);
    expect(getAvailablePlanningStep(repaired)).toBe(4);
    expect(getNavigablePlanningStep(repaired)).toBe(4);
    expect(getAvailablePlanningStep(reachPlanningStep(repaired, 2))).toBe(4);
    expect(repaired.form.exclusions).toEqual(["Рис"]);
  });

  it("preserves reached review for valid edits of an earlier block", () => {
    const reviewed = reachPlanningStep(createPlanningDraft(), 4);
    const edited = updatePlanningDraft(reviewed, "budget", 350);
    expect(getAvailablePlanningStep(edited)).toBe(4);
    expect(reachPlanningStep(edited, 2).form.budget).toBe(350);
  });

  it("starts a new plan with fresh defaults and no reached future steps", () => {
    const previous = updatePlanningDraft(reachPlanningStep(createPlanningDraft(), 4), "allergens", ["gluten"]);
    const fresh = freshDraft();
    expect(getAvailablePlanningStep(fresh)).toBe(1);
    expect(getNavigablePlanningStep(fresh)).toBe(1);
    expect(fresh.form).toEqual(initialMealPlanForm);
    expect(fresh.form.storeId).toBe("");
    expect(fresh.form.appliances).not.toBe(initialMealPlanForm.appliances);
    expect(previous.form.allergens).toEqual(["gluten"]);
    expect(previous.reachedStep).toBe(4);
  });

  it("loads saved conditions without losing the chosen store or later user edits", () => {
    const saved = { ...initialProfile, appliances: ["air_fryer" as const], budgetPerDay: 432.5, servings: 12, maxCookingMinutes: 25, allergens: ["soy" as const], exclusions: ["Сир, тертий"] };
    const initialized = initializePlanningConditions(createPlanningDraft(), saved);
    expect(initialized.form).toMatchObject({ storeId: "vasylkivska", appliances: ["Аерогриль"], budget: 432.5, servings: 12, maxMinutes: 25, allergens: ["soy"], exclusions: ["Сир, тертий"] });
    const edited = updatePlanningDraft(initialized, "budget", 250);
    expect(initializePlanningConditions(edited, saved)).toBe(edited);
  });

  it("keeps conditions accessible but blocks further steps in a new invalid draft", () => {
    const draft = updatePlanningDraft(createPlanningDraft(), "appliances", []);
    expect(getNavigablePlanningStep(draft)).toBe(2);
    expect(draft.reachedStep).toBe(1);
  });

  it("requires a selected store before opening the next step", () => {
    const draft = reachPlanningStep(createPlanningDraft(), 4);
    expect(hasSelectedStore(draft.form)).toBe(true);
    const invalid = { ...draft, form: { ...draft.form, storeId: "  " } };
    expect(getNavigablePlanningStep(invalid)).toBe(1);
    expect(invalid.reachedStep).toBe(4);
    expect(invalid.form.budget).toBe(draft.form.budget);
  });
});

describe("catalog switch", () => {
  const picked = (provider: "mock" | "silpo" | null) => {
    const draft = reachPlanningStep(createPlanningDraft(), 3);
    return { ...draft, form: { ...draft.form, storeProvider: provider } };
  };

  it("clears a branch of the other catalog and sends the wizard back to the store step", () => {
    const cleared = clearStoreOnCatalogChange(picked("silpo"), "mock");
    expect(cleared.form).toMatchObject({ storeId: "", storeName: "", storeMeta: "", storeProvider: null });
    expect(hasSelectedStore(cleared.form)).toBe(false);
    expect(getNavigablePlanningStep(cleared)).toBe(1);
    expect(cleared.form.budget).toBe(picked("silpo").form.budget);
  });

  it("keeps the draft untouched for the same catalog, no store or an unknown origin", () => {
    const same = picked("mock");
    expect(clearStoreOnCatalogChange(same, "mock")).toBe(same);
    const unknown = picked(null);
    expect(clearStoreOnCatalogChange(unknown, "silpo")).toBe(unknown);
    const empty = freshDraft();
    expect(clearStoreOnCatalogChange(empty, "silpo")).toBe(empty);
  });
});
