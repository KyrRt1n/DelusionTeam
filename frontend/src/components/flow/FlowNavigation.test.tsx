import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import { routes } from "../../app/routes.js";
import { getStepDestination, Progress } from "./FlowNavigation.js";

describe("preparation step navigation", () => {
  it("links completed steps and keeps current and future indicators static", () => {
    const html = renderToStaticMarkup(<StaticRouter location={routes.restrictions}><Progress step={3} /></StaticRouter>);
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
    const html = renderToStaticMarkup(<StaticRouter location={routes.store}><Progress step={1} /></StaticRouter>);
    expect(html).not.toContain("href=");
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Крок 1: Магазин" aria-current="step"');
  });

  it.each([
    [1, []],
    [2, [routes.store]],
    [3, [routes.store, routes.conditions]],
    [4, [routes.store, routes.conditions, routes.restrictions]],
  ] as const)("allows only earlier completed destinations from step %i", (step, destinations) => {
    const available = ([1, 2, 3, 4] as const).map((number) => getStepDestination(number, step)).filter((to) => to !== null);
    expect(available).toEqual(destinations);
  });

  it("removes forward links again after returning to an earlier step", () => {
    const reviewHtml = renderToStaticMarkup(<StaticRouter location={routes.review}><Progress step={4} /></StaticRouter>);
    const conditionsHtml = renderToStaticMarkup(<StaticRouter location={routes.conditions}><Progress step={2} /></StaticRouter>);
    expect(reviewHtml).toContain(`href="${routes.restrictions}"`);
    expect(conditionsHtml).not.toContain(`href="${routes.restrictions}"`);
    expect(conditionsHtml).not.toContain(`href="${routes.review}"`);
    expect(conditionsHtml).toContain(`href="${routes.store}"`);
  });
});
