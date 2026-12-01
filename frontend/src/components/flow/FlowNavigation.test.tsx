import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import { routes } from "../../app/routes.js";
import { MealPlanProvider } from "../../features/mealPlan/MealPlanProvider.js";
import { createPlanningDraft, getNavigablePlanningStep, reachPlanningStep, updatePlanningDraft, type PlanningDraft } from "../../features/mealPlan/planningDraft.js";
import { FlowActions, getStepDestination, Progress } from "./FlowNavigation.js";

const chosenStore = { storeId: "vasylkivska", storeName: "Сільпо", storeMeta: "Голосіївський район" };
const withStore = (draft: PlanningDraft): PlanningDraft => ({ ...draft, form: { ...draft.form, ...chosenStore } });

describe("preparation step navigation", () => {
  it("links completed steps and the numbered frontier while keeping the current step static", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.restrictions}><MealPlanProvider initialForm={chosenStore}><Progress step={3} /></MealPlanProvider></StaticRouter>);
    expect(html.match(/<a\s/g)).toHaveLength(3);
    expect(html).toContain(`href="${routes.store}"`);
    expect(html).toContain(`href="${routes.conditions}"`);
    expect(html).not.toContain(`href="${routes.restrictions}"`);
    expect(html).toContain(`href="${routes.review}"`);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('<span class="step-link" aria-label="Крок 3: Обмеження" aria-current="step">');
    expect(html).toMatch(new RegExp(`<li class=""><a[^>]*href="${routes.review}"[^>]*><span aria-hidden="true">4</span>`));
    expect(html).not.toContain("tabindex");
    expect(html).not.toContain('role="button"');
  });

  it("allows Conditions but no later destination on the first step", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.store}><MealPlanProvider initialForm={chosenStore}><Progress step={1} /></MealPlanProvider></StaticRouter>);
    expect(html.match(/<a\s/g)).toHaveLength(1);
    expect(html).toContain(`href="${routes.conditions}"`);
    expect(html).not.toContain(`href="${routes.restrictions}"`);
    expect(html).not.toContain(`href="${routes.review}"`);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Крок 1: Магазин" aria-current="step"');
  });

  it.each([
    [1, 1, [routes.conditions]],
    [1, 2, [routes.conditions, routes.restrictions]],
    [2, 2, [routes.store, routes.restrictions]],
    [1, 3, [routes.conditions, routes.restrictions, routes.review]],
    [2, 3, [routes.store, routes.restrictions, routes.review]],
    [3, 3, [routes.store, routes.conditions, routes.review]],
    [1, 4, [routes.conditions, routes.restrictions, routes.review]],
    [2, 4, [routes.store, routes.restrictions, routes.review]],
    [3, 4, [routes.store, routes.conditions, routes.review]],
    [4, 4, [routes.store, routes.conditions, routes.restrictions]],
  ] as const)("from step %i preserves reached step %i plus only its nearest frontier", (step, reached, destinations) => {
    const draft = reachPlanningStep(withStore(createPlanningDraft()), reached);
    const navigable = getNavigablePlanningStep(draft);
    const available = ([1, 2, 3, 4] as const).map((number) => getStepDestination(number, step, navigable)).filter((to) => to !== null);
    expect(available).toEqual(destinations);
  });

  it.each([[1, routes.store, 1], [2, routes.conditions, 2], [3, routes.restrictions, 3], [4, routes.review, 3]] as const)("renders the reached steps and one next link at step %i", (step, route, linkCount) => {
    const html = renderToStaticMarkup(<StaticRouter location={route}><MealPlanProvider initialForm={chosenStore}><Progress step={step} /></MealPlanProvider></StaticRouter>);
    expect(html.match(/<a\s/g)).toHaveLength(linkCount);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  });

  it("does not offer the current destination even after completing review", () => {
    for (const step of [1, 2, 3, 4] as const) expect(getStepDestination(step, step, 4)).toBeNull();
  });

  it("blocks reached later destinations until invalid conditions are repaired", () => {
    const reviewed = reachPlanningStep(withStore(createPlanningDraft()), 4);
    const invalid = updatePlanningDraft(reviewed, "appliances", []);
    const available = getNavigablePlanningStep(invalid);
    expect(getStepDestination(2, 1, available)).toBe(routes.conditions);
    expect(getStepDestination(3, 1, available)).toBeNull();
    expect(getStepDestination(4, 1, available)).toBeNull();
    const repaired = updatePlanningDraft(invalid, "appliances", ["Плита"]);
    expect(getStepDestination(4, 1, getNavigablePlanningStep(repaired))).toBe(routes.review);
  });

  it("opens no later step until a store is chosen from the branch list", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.store}><MealPlanProvider><Progress step={1} /></MealPlanProvider></StaticRouter>);
    expect(html.match(/<a\s/g)).toBeNull();
    expect(getNavigablePlanningStep(reachPlanningStep(createPlanningDraft(), 4))).toBe(1);
  });

  it("disables advancing during a pending save and keeps the back action available", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.review}><FlowActions backTo={routes.restrictions} nextTo={routes.planning} nextDisabled /></StaticRouter>);
    expect(html).toMatch(/<button[^>]*class="primary-button"[^>]*disabled=""/);
    expect(html).not.toMatch(/<button[^>]*class="secondary-button"[^>]*disabled=""/);
  });
});
