import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import App from "./App.js";
import { routes } from "./app/routes.js";
import { formatDemoBudgetStatus } from "./features/mealPlan/demoData.js";
import { getSavedPlansEmptyState } from "./pages/SavedPlansPage.js";

const renderRoute = (path: string) => renderToStaticMarkup(
  <StaticRouter location={path}>
    <App />
  </StaticRouter>,
);

describe("App routes", () => {
  it.each([
    [routes.plans, routes.plans],
    [routes.savedPlan, routes.plans],
    [routes.dish, routes.store],
    [routes.profile, routes.settings],
  ])("marks only the matching navigation section at %s", (path, activeRoute) => {
    const html = renderRoute(path);
    const activeLinks = html.match(/<a[^>]*aria-current="page"[^>]*>/g) ?? [];
    expect(activeLinks).toHaveLength(1);
    expect(activeLinks[0]).toContain(`href="${activeRoute}"`);
  });

  it("renders the approved welcome screen without unsupported live claims", () => {
    const html = renderRoute(routes.home);

    expect(html).toContain("Що приготувати сьогодні?");
    expect(html).toContain("Демо-каталог");
    expect(html).toContain("Підібрати страви");
    expect(html).toContain(`href="${routes.store}"`);
    expect(html).toContain(`href="${routes.plans}"`);
    expect(html).toContain(`href="${routes.settings}"`);
    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Токен:");
  });

  it("links both welcome-screen actions to real pages", () => {
    const html = renderRoute(routes.home);

    expect(html).toMatch(new RegExp(`<a[^>]*href="${routes.store}"[^>]*>Підібрати страви`));
    expect(html).toMatch(new RegExp(`<a[^>]*href="${routes.plans}"[^>]*>Переглянути останні плани</a>`));
  });

  it.each([
    [routes.store, "Де будемо купувати продукти?"],
    [routes.conditions, "Ваші умови на сьогодні"],
    [routes.restrictions, "Ціль та харчові обмеження"],
    [routes.review, "Перевірте налаштування"],
    [routes.planning, "Готуємо ваш план"],
    [routes.results, "Ваші варіанти вечері"],
    [routes.dish, "Куряче філе з гречкою та овочами"],
    [routes.secondDish, "Омлет з тунцем та зеленню"],
    [routes.replacement, "Оберіть заміну"],
    [routes.cart, "Перевірте кошик"],
    [routes.success, "Спочатку підтвердіть demo-кошик"],
    [routes.plans, "Мої плани"],
    [routes.savedPlan, "Куряче філе з гречкою та овочами"],
    [routes.settings, "Налаштування"],
    [routes.profile, "Особисті параметри"],
    [routes.systemStates, "Системні стани Cooksi"],
  ] as const)("renders %s as an explicit page route", (path, title) => {
    const html = renderRoute(path);

    expect(html).toContain(title);
    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Токен:");
    expect(html).not.toContain("Резерв зафіксовано на 60 хвилин");
  });

  it("keeps demo result totals internally consistent", () => {
    const html = renderRoute(routes.results);

    expect(html).toContain("216,40 грн");
    expect(html).toContain("33,60 грн залишиться");
    expect(html).toContain("198,70 грн");
    expect(html).toContain("51,30 грн залишиться");
    expect(html).toContain("Демо-дані");
  });

  it("explains when a fixed demo example exceeds the selected budget", () => {
    expect(formatDemoBudgetStatus(150, 198.7)).toBe(
      "Демо-приклад не вкладається у вибраний бюджет · не вистачає 48,70 грн",
    );
  });

  it("uses the same package total on dish and cart routes", () => {
    const dishHtml = renderRoute(routes.dish);
    const cartHtml = renderRoute(routes.cart);

    expect(dishHtml).toContain("216,40 грн");
    expect(dishHtml).toContain("33,60 грн");
    expect(cartHtml).toContain("216,40 грн");
    expect(cartHtml).toContain("33,60 грн");
  });

  it("keeps external cart confirmation disabled by default", () => {
    const html = renderRoute(routes.cart);

    expect(html).toContain("Я перевірив товари, кількість і обмеження");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Показати demo-підтвердження<\/button>/);
  });

  it("keeps the second dish total across details and cart routes", () => {
    const dishHtml = renderRoute(routes.secondDish);
    const cartHtml = renderRoute(`${routes.cart}?dish=omelette`);

    expect(dishHtml).toContain("198,70 грн");
    expect(dishHtml).toContain("51,30 грн");
    expect(dishHtml).toContain("2 порції");
    expect(cartHtml).toContain("Тунець у власному соку");
    expect(cartHtml).toContain("198,70 грн");
    expect(cartHtml).toContain("Товари для demo-рецепта на 2 порції");
  });

  it("guards a direct success route until the matching cart is confirmed", () => {
    const successHtml = renderRoute(`${routes.success}?dish=omelette`);

    expect(successHtml).toContain("Спочатку підтвердіть demo-кошик");
    expect(successHtml).toContain(`href="${routes.cart}?dish=omelette"`);
    expect(successHtml).not.toContain("Товари додано до кошика");
  });

  it("keeps secondary screens truthful about frontend-only data", () => {
    const html = [routes.plans, routes.savedPlan, routes.settings, routes.profile, routes.systemStates]
      .map(renderRoute)
      .join("");

    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Синхронізація активна");
    expect(html).not.toContain("Ціни актуальні");
    expect(html).toContain("не є медичними фактами");
  });

  it("names the settings serving controls for assistive technology", () => {
    const html = renderRoute(routes.settings);

    expect(html).toContain('aria-label="Зменшити кількість порцій"');
    expect(html).toContain('aria-label="Збільшити кількість порцій"');
  });

  it("distinguishes no saved plans from a search with no matches", () => {
    expect(getSavedPlansEmptyState(0, false).title).toBe("У вас ще немає збережених планів");
    expect(getSavedPlansEmptyState(2, true).title).toBe("Нічого не знайдено");
  });
});
