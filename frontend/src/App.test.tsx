import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import App from "./App.js";
import { routes } from "./app/routes.js";
import { formatDemoBudgetStatus, normalizeCookingTimeLimit } from "./features/mealPlan/demoData.js";
import { initialProfile, type PreferencesResult } from "./features/preferences/preferencesClient.js";

const loadedProfile = {
  ...initialProfile,
  userId: "11111111-1111-4111-8111-111111111111",
  updatedAt: "2026-09-27T12:00:00.000Z",
};

const renderRoute = (path: string, preferences?: PreferencesResult) => {
  const queryClient = new QueryClient();
  if (preferences) queryClient.setQueryData(["preferences"], preferences);
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <StaticRouter location={path}><App /></StaticRouter>
    </QueryClientProvider>,
  );
};

describe("manual nutrition targets (US-3.5)", () => {
  it("AC-US-3.5-01 offers goal-based targets by default and shows saved manual targets", () => {
    const byGoal = renderRoute(routes.profile, { status: "ready", profile: loadedProfile });
    expect(byGoal).toContain("Добова ціль калорій і БЖВ");
    expect(byGoal).toContain("рахуються за вашими параметрами");
    expect(byGoal).not.toContain("profile-override-kcal");

    const manualOverride = { kcal: 2000, proteinG: 120, fatG: 60, carbsG: 245 };
    const manual = renderRoute(routes.profile, { status: "ready", profile: { ...loadedProfile, manualOverride } });
    expect(manual).toMatch(/id="profile-override-kcal"[^>]*value="2000"|value="2000"[^>]*id="profile-override-kcal"/);
    expect(manual).toContain("Вуглеводи, г");
    expect(manual).not.toContain("За вказаними БЖВ");

    const settings = renderRoute(routes.settings, { status: "ready", profile: { ...loadedProfile, manualOverride } });
    expect(settings).toContain("Власна ціль: 2000 ккал");
  });
});

describe("App routes", () => {
  it.each([
    [routes.plans, routes.plans],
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
    // Sign-in is still loading in a static render: the badge does not claim the demo catalog yet.
    expect(html).toContain("Каталог…");
    expect(html).not.toContain("Демо-каталог");
    expect(html).toContain("Підібрати страви");
    expect(html).toContain(`href="${routes.store}"`);
    expect(html).toContain(`href="${routes.plans}"`);
    expect(html).toContain(`href="${routes.settings}"`);
    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Токен:");
  });

  it("links both welcome-screen actions to real pages", () => {
    const html = renderRoute(routes.home).replace(/<svg\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg>/g, "").replace(/>\s+/g, ">");

    expect(html).toMatch(new RegExp(`<a[^>]*href="${routes.store}"[^>]*>Підібрати страви`));
    expect(html).toMatch(new RegExp(`<a[^>]*href="${routes.plans}"[^>]*>Мої плани</a>`));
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
    [routes.cart, "Перевірте кошик"],
    [routes.success, "Спочатку підтвердіть demo-кошик"],
    [routes.plans, "Мої плани"],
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
    const html = renderRoute(routes.cart).replace(/<svg\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg>/g, "").replace(/>\s+/g, ">");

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
    const html = [routes.plans, routes.systemStates]
      .map((route) => renderRoute(route))
      .join("") + renderRoute(routes.settings, { status: "ready", profile: loadedProfile })
      + renderRoute(routes.profile, { status: "ready", profile: loadedProfile });

    expect(html).not.toContain("Онлайн MCP");
    expect(html).not.toContain("Синхронізація активна");
    expect(html).not.toContain("Ціни актуальні");
    expect(html).toContain("не є медичною порадою");
  });

  it("names the settings serving controls for assistive technology", () => {
    const html = renderRoute(routes.settings, { status: "ready", profile: loadedProfile });

    expect(html).toContain('aria-label="Зменшити кількість порцій"');
    expect(html).toContain('aria-label="Збільшити кількість порцій"');
  });

  it.each([routes.conditions, routes.settings])("keeps serving units outside animated digits and announces the full count at %s", (path) => {
    const html = renderRoute(path, { status: "ready", profile: loadedProfile });
    const content = html.match(/<strong[^>]*aria-live="polite"[^>]*aria-atomic="true"[^>]*>(.*?)<\/strong>/)?.[1];

    expect(content).toBeDefined();
    expect(content).toMatch(/<span[^>]*data-motion-counter[^>]*>\d+<\/span>/);
    expect(content).not.toMatch(/data-motion-counter[^>]*>[^<]*порц/);
    if (path === routes.settings) expect(content).toContain("</span> порції");
  });

  it("renders the food exclusion controls without helper copy", () => {
    const html = renderRoute(routes.restrictions);

    expect(html).toContain("Додати");
    expect(html).not.toContain("Введіть продукт і натисніть");
    expect(html).toContain('aria-label="Прибрати Гриби"');
  });

  it("uses a dedicated add-button style for exclusion inputs", () => {
    const settings = renderRoute(routes.settings, { status: "ready", profile: loadedProfile });
    const restrictions = renderRoute(routes.restrictions);

    expect(settings).toContain('class="exclusion-add-button"');
    expect(restrictions).toContain('class="exclusion-add-button"');
  });

  it("uses the same maximum cooking times in settings and meal-plan creation", () => {
    const settings = renderRoute(routes.settings, { status: "ready", profile: { ...loadedProfile, maxCookingMinutes: 25 } });
    const conditions = renderRoute(routes.conditions);

    for (const label of ["15 хв", "30 хв", "45 хв", "До 1 години", "Без обмежень"]) {
      expect(settings).toContain(label);
      expect(conditions).toContain(label);
    }
    expect(settings).toContain('class="settings-time-fieldset"');
    expect(settings).not.toContain(">25 хв</button>");
    expect(normalizeCookingTimeLimit(25)).toBe(30);
    expect(normalizeCookingTimeLimit(120)).toBe(240);
  });

  it("uses distinct appliance icons instead of the repeated fallback glyph", () => {
    const html = renderRoute(routes.settings, { status: "ready", profile: loadedProfile });

    expect((html.match(/appliance-icon-frame appliance-icon-frame--/g) ?? []).length).toBe(8);
    expect((html.match(/class="appliance-icon"/g) ?? []).length).toBe(8);
    expect(html).toContain("appliance-icon-frame--kettle");
    expect(html).toContain("appliance-icon-frame--blender");
    expect(html).not.toContain("♜");
    expect(html).not.toContain("appliance-glyph");
    expect(html).toContain("appliance-icon-frame--microwave");
  });

  it("shows first-profile creation on a preferences 404", () => {
    const settings = renderRoute(routes.settings, { status: "missing" });
    const profile = renderRoute(routes.profile, { status: "missing" });
    expect(settings).toContain("Профіль ще не створено");
    expect(settings).toContain("Створити профіль");
    expect(profile).toContain("Перевірте значення й збережіть профіль");
  });

  it("does not offer saving without a session", () => {
    const html = renderRoute(routes.settings, { status: "unauthorized" });
    expect(html).toContain("Увійдіть через GitHub");
    expect(html).not.toContain("Створити профіль");
    expect(html).not.toContain("Зберегти налаштування");
  });

  it("renders stored profile values on both linked screens", () => {
    const profile = { ...loadedProfile, ageYears: 31, budgetPerDay: 700, isDemoProfile: false };
    const settings = renderRoute(routes.settings, { status: "ready", profile });
    const personal = renderRoute(routes.profile, { status: "ready", profile });
    expect(settings).toContain("Бюджет на день, грн");
    expect(settings).toContain('value="700"');
    expect(settings).toContain("31 років");
    expect(personal).toContain('value="31"');
  });

  it("presents profile cancellation as a centered secondary action", () => {
    const html = renderRoute(routes.profile, { status: "ready", profile: loadedProfile });

    expect(html).toMatch(new RegExp(`<a[^>]*class="secondary-button"[^>]*href="${routes.settings}"[^>]*>Скасувати зміни</a>`));
  });

  it("keeps no route to the removed demo saved-plan and demo replacement screens", () => {
    expect(renderRoute("/plans/chicken-buckwheat")).not.toContain("Видалити зі збережених");
    expect(renderRoute("/plan/products/chicken/replacement")).not.toContain("Оберіть заміну");
    const linked = Object.values(routes).map((path) => renderRoute(path)).join("");
    expect(linked).not.toContain("/plans/chicken-buckwheat");
    expect(linked).not.toContain("/plan/products/chicken/replacement");
  });
});
