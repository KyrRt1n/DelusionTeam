import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import App from "./App.js";
import { routes } from "./app/routes.js";

const renderRoute = (path: string) => renderToStaticMarkup(
  <MemoryRouter initialEntries={[path]}>
    <App />
  </MemoryRouter>,
);

describe("App routes", () => {
  it("renders the approved welcome screen without unsupported live claims", () => {
    const html = renderRoute(routes.home);

    expect(html).toContain("Що приготувати сьогодні?");
    expect(html).toContain("Демо-каталог");
    expect(html).toContain("Підібрати страви");
    expect(html).toContain(`href="${routes.store}"`);
    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Токен:");
  });

  it.each([
    [routes.store, "Де будемо купувати продукти?"],
    [routes.conditions, "Ваші умови на сьогодні"],
    [routes.restrictions, "Ціль та харчові обмеження"],
    [routes.review, "Перевірте налаштування"],
    [routes.planning, "Готуємо ваш план"],
    [routes.results, "Ваші варіанти вечері"],
    [routes.dish, "Куряче філе з гречкою та овочами"],
    [routes.replacement, "Оберіть заміну"],
    [routes.cart, "Перевірте кошик"],
    [routes.success, "Товари додано до кошика"],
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
});
