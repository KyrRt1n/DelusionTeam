import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import { routes } from "../../app/routes.js";
import { MealPlanProvider } from "../../features/mealPlan/MealPlanProvider.js";
import { getStepDestination, Progress } from "./FlowNavigation.js";

describe("preparation step navigation", () => {
  it("provides four named destinations with one current step", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.restrictions}><MealPlanProvider><Progress step={3} /></MealPlanProvider></StaticRouter>);
    for (const route of [routes.store, routes.conditions, routes.restrictions, routes.review]) expect(html).toContain(`href="${route}"`);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Крок 3: Обмеження" aria-current="step"');
    expect(html).toContain('aria-label="Крок 1: Магазин"');
    expect(html).toContain('aria-label="Крок 4: Перевірка"');
  });

  it("allows moving forward with valid conditions", () => {
    const form = { appliances: ["Плита"], budget: 250 };
    expect(getStepDestination(3, form)).toEqual({ to: routes.restrictions, needsValidation: false });
    expect(getStepDestination(4, form)).toEqual({ to: routes.review, needsValidation: false });
  });

  it.each([
    { appliances: [], budget: 250 },
    { appliances: ["Плита"], budget: Number.NaN },
    { appliances: ["Плита"], budget: 0 },
    { appliances: ["Плита"], budget: 100_001 },
  ])("returns invalid drafts to conditions before advancing: %j", (form) => {
    expect(getStepDestination(3, form)).toEqual({ to: routes.conditions, needsValidation: true });
    expect(getStepDestination(4, form)).toEqual({ to: routes.conditions, needsValidation: true });
  });

  it("allows backward navigation while a draft is incomplete", () => {
    const form = { appliances: [], budget: Number.NaN };
    expect(getStepDestination(1, form)).toEqual({ to: routes.store, needsValidation: false });
    expect(getStepDestination(2, form)).toEqual({ to: routes.conditions, needsValidation: false });
    expect(getStepDestination(3, form, 4)).toEqual({ to: routes.restrictions, needsValidation: false });
  });
});
