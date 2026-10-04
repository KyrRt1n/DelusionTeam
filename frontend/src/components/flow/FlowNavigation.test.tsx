import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import { routes } from "../../app/routes.js";
import { MealPlanProvider } from "../../features/mealPlan/MealPlanProvider.js";
import { createPlanningDraft, getAvailablePlanningStep, reachPlanningStep, updatePlanningDraft } from "../../features/mealPlan/planningDraft.js";
import { getStepDestination, Progress } from "./FlowNavigation.js";

describe("preparation step navigation", () => {
  it("links completed steps and keeps current and future indicators static", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.restrictions}><MealPlanProvider><Progress step={3} /></MealPlanProvider></StaticRouter>);
    expect(html.match(/<a\s/g)).toHaveLength(2);
    expect(html).toContain(`href="${routes.store}"`);
    expect(html).toContain(`href="${routes.conditions}"`);
    expect(html).not.toContain(`href="${routes.restrictions}"`);
    expect(html).not.toContain(`href="${routes.review}"`);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('<span class="step-link" aria-label="Крок 3: Обмеження" aria-current="step">');
    expect(html).toContain('<span class="step-link" aria-label="Крок 4: Перевірка" aria-disabled="true">');
    expect(html).not.toContain("tabindex");
    expect(html).not.toContain('role="button"');
  });

  it("has no navigable progress items on the first step", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.store}><MealPlanProvider><Progress step={1} /></MealPlanProvider></StaticRouter>);
    expect(html).not.toContain("href=");
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Крок 1: Магазин" aria-current="step"');
  });

  it.each([
    [1, 1, []],
    [1, 2, [routes.conditions]],
    [2, 2, [routes.store]],
    [1, 3, [routes.conditions, routes.restrictions]],
    [2, 3, [routes.store, routes.restrictions]],
    [3, 3, [routes.store, routes.conditions]],
    [1, 4, [routes.conditions, routes.restrictions, routes.review]],
    [2, 4, [routes.store, routes.restrictions, routes.review]],
    [3, 4, [routes.store, routes.conditions, routes.review]],
    [4, 4, [routes.store, routes.conditions, routes.restrictions]],
  ] as const)("from step %i links only destinations already reached through step %i", (step, reached, destinations) => {
    const available = ([1, 2, 3, 4] as const).map((number) => getStepDestination(number, step, reached)).filter((to) => to !== null);
    expect(available).toEqual(destinations);
  });

  it("does not offer the current destination even after completing review", () => {
    for (const step of [1, 2, 3, 4] as const) expect(getStepDestination(step, step, 4)).toBeNull();
  });

  it("blocks reached later destinations until invalid conditions are repaired", () => {
    const reviewed = reachPlanningStep(createPlanningDraft(), 4);
    const invalid = updatePlanningDraft(reviewed, "appliances", []);
    const available = getAvailablePlanningStep(invalid);
    expect(getStepDestination(2, 1, available)).toBe(routes.conditions);
    expect(getStepDestination(3, 1, available)).toBeNull();
    expect(getStepDestination(4, 1, available)).toBeNull();
    const repaired = updatePlanningDraft(invalid, "appliances", ["Плита"]);
    expect(getStepDestination(4, 1, getAvailablePlanningStep(repaired))).toBe(routes.review);
  });
});
