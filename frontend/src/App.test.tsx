import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import App from "./App.js";
import DemoFlow from "./DemoFlow.js";

describe("App", () => {
  it("renders the approved welcome screen without unsupported live claims", () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain("Що приготувати сьогодні?");
    expect(html).toContain("Демо-каталог");
    expect(html).toContain("Підібрати страви");
    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Токен:");
  });

  it.each([
    [1, "Де будемо купувати продукти?"],
    [2, "Ваші умови на сьогодні"],
    [3, "Ціль та харчові обмеження"],
    [4, "Перевірте налаштування"],
    [5, "Готуємо ваш план"],
    [6, "Ваші варіанти вечері"],
    [7, "Куряче філе з гречкою та овочами"],
    [8, "Оберіть заміну"],
    [9, "Перевірте кошик"],
    [10, "Товари додано до кошика"],
  ] as const)("renders demo flow step %i", (step, title) => {
    const html = renderToStaticMarkup(<DemoFlow onExit={() => undefined} initialStep={step} />);

    expect(html).toContain(title);
    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Токен:");
    expect(html).not.toContain("Резерв зафіксовано на 60 хвилин");
  });

  it("keeps demo result totals internally consistent", () => {
    const html = renderToStaticMarkup(<DemoFlow onExit={() => undefined} initialStep={6} />);

    expect(html).toContain("216,40 грн");
    expect(html).toContain("33,60 грн залишиться");
    expect(html).toContain("198,70 грн");
    expect(html).toContain("51,30 грн залишиться");
    expect(html).toContain("Демо-дані");
  });

  it("uses the same package total on dish and cart screens", () => {
    const dishHtml = renderToStaticMarkup(<DemoFlow onExit={() => undefined} initialStep={7} />);
    const cartHtml = renderToStaticMarkup(<DemoFlow onExit={() => undefined} initialStep={9} />);

    expect(dishHtml).toContain("216,40 грн");
    expect(dishHtml).toContain("33,60 грн");
    expect(cartHtml).toContain("216,40 грн");
    expect(cartHtml).toContain("33,60 грн");
  });
});
