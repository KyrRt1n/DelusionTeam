import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import App from "../../App.js";
import { planRoutes, routes } from "../../app/routes.js";
import { MealPlanHttpError, type MealPlanResult, type ProductCard } from "../../features/mealPlan/mealPlanClient.js";
import { forgetCreatedPlan, forgetCreatedPlans, rememberCreatedPlan } from "../../features/mealPlan/planSession.js";
import { chickenIngredientId, dishId, herbsIngredientId, planId, sampleListItem, samplePlan } from "../../features/mealPlan/testPlan.js";
import { mealPlanKey, mealPlanListKey, productCardKey } from "../../features/mealPlan/useMealPlanApi.js";
import { needsPhotoLookup } from "../../components/mealPlan/PlanProductPhoto.js";
import ProductCardModal from "../../components/mealPlan/ProductCardModal.js";
import { branchesKey } from "../../features/branches/useBranches.js";
import { silpoConnectionKey } from "../../features/silpo/useSilpoConnection.js";
import { initialProfile } from "../../features/preferences/preferencesClient.js";
import { checkedVariantsLabel, describePlanningFailure, planningStepFor, planningBlocker, PLANNING_STEPS } from "./PlanningPage.js";
import ConditionsPage from "./ConditionsPage.js";
import RestrictionsPage from "./RestrictionsPage.js";
import ReviewPage from "./ReviewPage.js";
import { MealPlanProvider } from "../../features/mealPlan/MealPlanProvider.js";
import { initialMealPlanForm } from "../../features/mealPlan/demoData.js";
import type { MealPlanForm } from "../../features/mealPlan/types.js";
import type { ReactElement } from "react";
import { replacementContext } from "./PlanReplacementPage.js";
import { describeBranchesError, splitByMatch, storeChoices } from "./StoreSelectionPage.js";
import { BranchesHttpError } from "../../features/branches/branchesClient.js";

const render = (path: string, plan: unknown = samplePlan, seed?: (client: QueryClient) => void) => {
  const client = new QueryClient();
  client.setQueryData(mealPlanKey(planId), plan);
  seed?.(client);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}><StaticRouter location={path}><App /></StaticRouter></QueryClientProvider>,
  );
};
const text = (html: string) => html.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

afterEach(() => forgetCreatedPlans());

describe("real plan pages", () => {
  it("shows the stored dishes with a link to each dish and to the shopping list", () => {
    const html = render(planRoutes.result(planId));
    expect(html).toContain("Куряче філе з гречкою та овочами");
    expect(html).toContain(planRoutes.dish(planId, dishId));
    expect(html).toContain(planRoutes.shoppingList(planId));
    expect(html.indexOf(planRoutes.shoppingList(planId))).toBeLessThan(html.indexOf(planRoutes.dish(planId, dishId)));
    expect(html).toContain('class="plan-meal-photo"');
    expect(html).toMatch(/<img[^>]+src="[^"]*chicken-buckwheat\.avif"/);
    expect(text(html)).toContain("Вечеря");
  });

  it("shows whole packages, line total, leftover and the explicit overrun", () => {
    const plain = text(render(planRoutes.shoppingList(planId)));
    expect(plain).toContain("Купити 2 × 450 г Для рецепта 750 г Залишиться 150 г");
    expect(plain).toContain("178,00 грн");
    expect(plain).toContain("Знайдені товари вже перевищують бюджет на 28,00 грн");
  });

  it("flags a missing product and does not call the sum a full receipt", () => {
    const plain = text(render(planRoutes.shoppingList(planId)));
    expect(plain).toContain("Не підібрано в цьому магазині");
    expect(plain).toContain("Підібрати товар для «зелень");
    expect(plain).toContain("Список неповний");
    expect(plain).toContain("Знайдені товари");
  });

  it("keeps kopecks of the budget and hides the remainder for an incomplete list that fits the budget", () => {
    const plan = { ...samplePlan, status: "ready" as const, summary: { totalPrice: 100, budget: 150.75, isOverBudget: false, overBudgetBy: 0 } };
    const plain = text(render(planRoutes.shoppingList(planId), plan));
    expect(plain).toContain("Знайдені товари");
    expect(plain).toContain("150,75 грн");
    expect(plain).not.toContain("Залишок");
    expect(text(render(planRoutes.result(planId), plan))).toContain("150,75 грн");
  });

  it("shows ingredients with matched products, steps and allergens on the dish page", () => {
    const plain = text(render(planRoutes.dish(planId, dishId)));
    expect(plain).toContain("куряче філе");
    expect(plain).toContain("Стегно куряче без кістки, 450 г");
    expect(plain).toContain("немає в магазині");
    expect(plain).toContain("Містить: яйця");
    expect(plain).toContain("Обсмажте філе до готовності.");
  });

  it("links the dish to its original recipe only when it has an attribution", () => {
    const attribution = { name: "Євген Клопотенко", url: "https://klopotenko.com/udon-z-kurkoyu-ta-ovochamy-vid-yevgena-klopotenka/" };
    const plan: MealPlanResult = { ...samplePlan, dishes: [{ ...samplePlan.dishes[0]!, attribution }] };
    const html = render(planRoutes.dish(planId, dishId), plan);
    expect(html).toContain(`href="${attribution.url}"`);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(text(html)).toContain("Рецепт за мотивами: Євген Клопотенко");
    expect(render(planRoutes.dish(planId, dishId))).not.toContain("Оригінальний рецепт");
  });

  it("renders explicit states for an unknown dish and a missing plan", () => {
    expect(text(render(planRoutes.dish(planId, "nope")))).toContain("Страву не знайдено");
    expect(text(render(planRoutes.result(planId), null))).toContain("План не знайдено");
  });

  it("shows the loading state while the plan is being read", () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}><StaticRouter location={planRoutes.result(planId)}><App /></StaticRouter></QueryClientProvider>,
    );
    expect(text(html)).toContain("Завантажуємо план");
    expect(html).toContain('class="skeleton-block');
    expect(text(html)).not.toContain("Створити новий план");
  });

  it("finds a bundled recipe photo for an older saved plan despite title casing and spacing", () => {
    const plan: MealPlanResult = { ...samplePlan, dishes: [{ ...samplePlan.dishes[0]!, title: "  КУРЯЧИЙ  СУП З МАКАРОНАМИ " }] };
    const html = render(planRoutes.result(planId), plan);
    expect(html).toMatch(/<img[^>]+src="[^"]*chicken-noodle-soup\.avif"/);
    expect(html).not.toContain("Ілюстрація до прийому їжі");
  });

  it("shows a labeled meal-slot illustration for generated recipes and never names the internal generator", () => {
    const plan: MealPlanResult = { ...samplePlan, dishes: [{ ...samplePlan.dishes[0]!, source: "codex" }] };
    const html = render(planRoutes.result(planId), plan);
    expect(html).toMatch(/<img[^>]+src="[^"]*dinner\.avif"/);
    expect(text(html)).toContain("Ілюстрація до прийому їжі");
    expect(text(html)).toContain("Новий рецепт");
    expect(html).not.toContain("Codex");
  });

  it("shows a meal-slot photo when a saved recipe has no bundled image", () => {
    const plan: MealPlanResult = { ...samplePlan, dishes: [{ ...samplePlan.dishes[0]!, title: "Домашній йогурт", mealSlot: "breakfast" }] };
    const html = render(planRoutes.result(planId), plan);
    expect(html).toMatch(/<img[^>]+src="[^"]*breakfast\.avif"/);
    expect(text(html)).toContain("Ілюстрація до прийому їжі");
  });

  it("treats the smoothie image as recipe-specific when the actual dish is that smoothie", () => {
    const plan: MealPlanResult = { ...samplePlan, dishes: [{ ...samplePlan.dishes[0]!, title: "Смузі з бананом, йогуртом і вівсянкою", mealSlot: "snack" }] };
    const html = render(planRoutes.result(planId), plan);
    expect(html).toMatch(/<img[^>]+src="[^"]*banana-oat-smoothie\.avif"/);
    expect(html).not.toContain("Ілюстрація до прийому їжі");
  });

  it("marks demo catalog data on every plan page", () => {
    for (const path of [planRoutes.result(planId), planRoutes.dish(planId, dishId), planRoutes.shoppingList(planId), planRoutes.replacement(planId, chickenIngredientId)]) {
      expect(text(render(path))).toContain("демо-дані");
    }
    const real = { ...samplePlan, catalog: { provider: "silpo" as const, isDemoData: false } };
    expect(text(render(planRoutes.result(planId), real))).not.toContain("демо-дані");
  });
});

describe("cart confirmation (Safe-Write)", () => {
  it("keeps the demo-cart button disabled until the user confirms the review", () => {
    const html = render(planRoutes.shoppingList(planId)).replace(/<svg\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg>/g, "");
    expect(text(html)).toContain("Товари, кількість і обмеження перевірено");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>\s*Додати в демо-кошик/);
  });

  it("does not offer to write to the Silpo cart", () => {
    const silpo = { ...samplePlan, catalog: { provider: "silpo" as const, isDemoData: false } };
    const plain = text(render(planRoutes.shoppingList(planId), silpo));
    expect(plain).toContain("Автоматичне додавання в кошик «Сільпо» ще не підключено");
    expect(plain).not.toContain("Додати в демо-кошик");
  });
});

describe("shopping list export", () => {
  it("offers copy, Telegram share and print, and a bought tick per product", () => {
    const html = render(planRoutes.shoppingList(planId));
    const plain = text(html);
    expect(plain).toContain("Скопіювати");
    expect(html).toContain("https://t.me/share/url?");
    expect(plain).toContain("Друкувати");
    expect(html.match(/class="shopping-bought"><input type="checkbox"/g)?.length).toBe(samplePlan.shoppingList.items.length);
  });
});

describe("dish cost (US-5.2)", () => {
  it("offers another dish on each card of the result page (US-5.1)", () => {
    const html = render(planRoutes.result(planId));
    expect(text(html)).toContain("Інша страва");
    expect(html).toContain('aria-expanded="false"');
  });

  it("AC-US-5.2-01 shows the whole-package cost on each dish card and on the dish page", () => {
    expect(text(render(planRoutes.result(planId)))).toMatch(/Покупка для страви: [\d,]+ грн цілими упаковками|Знайдені товари для страви/);
    expect(text(render(planRoutes.dish(planId, dishId)))).toMatch(/(Покупка|Знайдені товари) для страви/);
  });
});

describe("saved plans (US-5.6, US-5.7)", () => {
  it("AC-US-5.6-01 says a plan created in this session was saved automatically", () => {
    rememberCreatedPlan(planId);
    const plain = text(render(planRoutes.result(planId)));
    expect(plain).toContain("План збережено");
    expect(plain).not.toContain("Збережені ціни плану");
  });

  it("AC-US-5.7-01 marks prices and availability of an opened saved plan as historical on all plan pages", () => {
    for (const path of [planRoutes.result(planId), planRoutes.dish(planId, dishId), planRoutes.shoppingList(planId)]) {
      const plain = text(render(path));
      expect(plain).toContain("Збережені ціни плану");
      expect(plain).not.toContain("План збережено");
    }
  });

  it("shows the historical price note after forgetting a session-created plan, as when opening from SavedPlansPage", () => {
    rememberCreatedPlan(planId);
    forgetCreatedPlan(planId);
    const plain = text(render(planRoutes.result(planId)));
    expect(plain).toContain("Збережені ціни плану");
    expect(plain).not.toContain("План збережено");
  });

  it("warns that real store prices of an old plan may have changed, but not for demo data", () => {
    const real = { ...samplePlan, catalog: { provider: "silpo" as const, isDemoData: false } };
    expect(text(render(planRoutes.shoppingList(planId), real))).toContain("Ціни могли змінитися");
    expect(text(render(planRoutes.shoppingList(planId)))).not.toContain("Ціни могли змінитися");
  });

  it("recovers the Silpo branch name on a saved plan and its shopping list", () => {
    const real = { ...samplePlan, catalog: { provider: "silpo" as const, isDemoData: false } };
    const item = samplePlan.shoppingList.items[0];
    if (!item) throw new Error("sample plan has no shopping items");
    for (const path of [planRoutes.result(planId), planRoutes.shoppingList(planId)]) {
      const html = render(path, real, (client) => {
        client.setQueryData(silpoConnectionKey, { configured: true, connected: true, expiresAt: null });
        client.setQueryData(productCardKey(planId, item.providerProductId), { branch: { branchId: samplePlan.branchId, displayName: "Сільпо, вул. Велика Васильківська" } });
      });
      const plain = text(html);
      expect(plain).toContain("Сільпо, вул. Велика Васильківська");
      expect(plain).toContain("Самовивіз · каталог «Сільпо»");
    }
  });

  it("AC-US-5.7-01 lists own saved plans with date, dishes, total vs budget, badges and a link to the plan", () => {
    const plain = text(render(routes.plans, samplePlan, (client) => client.setQueryData(mealPlanListKey, [sampleListItem])));
    const html = render(routes.plans, samplePlan, (client) => client.setQueryData(mealPlanListKey, [sampleListItem]));
    expect(plain).toContain("Збережено 9 листопада 2026");
    expect(plain).toContain("Куряче філе з гречкою та овочами");
    expect(plain).toContain("178,00 грн");
    expect(plain).toContain("бюджет 150,00 грн");
    expect(plain).toContain("більше за бюджет на 28,00 грн");
    expect(plain).toContain("Перевищує бюджет");
    expect(plain).toContain("демо-дані");
    expect(plain).toContain("порція ×1,2 (+20%)");
    expect(html).toContain(`href="${planRoutes.result(planId)}"`);
  });

  it("AC-US-5.7-01 hides the portion badge for the standard portion and the demo badge for real catalog data", () => {
    const item = { ...sampleListItem, portionScale: 1, status: "ready" as const, totalPrice: 120, catalog: { provider: "silpo" as const, isDemoData: false } };
    const plain = text(render(routes.plans, samplePlan, (client) => client.setQueryData(mealPlanListKey, [item])));
    expect(plain).not.toContain("порція ×");
    expect(plain).not.toContain("демо-дані");
    expect(plain).not.toContain("Перевищує бюджет");
    // The list item has no completeness flag, so the card never claims a remainder.
    expect(plain).toContain("Сума знайдених товарів 120,00 грн");
    expect(plain).not.toContain("залишок");
  });

  it("AC-US-5.7-02 shows an honest empty state with a planning CTA and no invented entries", () => {
    const html = render(routes.plans, samplePlan, (client) => client.setQueryData(mealPlanListKey, []));
    const plain = text(html);
    expect(plain).toContain("Збережених планів ще немає");
    expect(plain).toContain("Підібрати страви");
    expect(html).toContain(`href="${routes.store}"`);
    expect(plain).not.toContain("Куряче філе");
    expect(html).not.toContain("saved-plan-card");
  });

  it("shows a loading state while the list is read", () => {
    expect(text(render(routes.plans))).toContain("Завантажуємо збережені плани");
  });
});

describe("nutrition and allergens (US-5.4, US-5.5)", () => {
  it("AC-US-5.4-01 shows per-serving kcal and macros with the product source", () => {
    const complete = { ...samplePlan.nutrition, isComplete: true, unknownIngredientIds: [] };
    const plan: MealPlanResult = { ...samplePlan, nutrition: complete, dishes: [{ ...samplePlan.dishes[0]!, nutrition: complete }] };
    const plain = text(render(planRoutes.dish(planId, dishId), plan));
    expect(plain).toContain("310 ккал");
    expect(plain).toContain("41,5 г");
    expect(plain).toContain("з даних товару");
    expect(plain).not.toContain("дані неповні");
  });

  it("AC-US-5.4-01 labels a reference estimate as such, never as product data", () => {
    const estimate = { ...samplePlan.nutrition, isComplete: true, unknownIngredientIds: [], source: "reference_estimate" as const };
    const plan: MealPlanResult = { ...samplePlan, nutrition: estimate, dishes: [{ ...samplePlan.dishes[0]!, nutrition: estimate }] };
    const plain = text(render(planRoutes.dish(planId, dishId), plan));
    expect(plain).toContain("довідкова оцінка");
  });

  it("AC-US-5.4-02 marks incomplete sums and per-ingredient unknown data without substituting zeros", () => {
    const plain = text(render(planRoutes.dish(planId, dishId)));
    expect(plain).toContain("без даних для");
    expect(plain).toContain("поживність: невідомо");
    expect(text(render(planRoutes.result(planId)))).toContain("дані неповні");
  });

  it("AC-US-5.4-02 shows no numbers at all when the nutrition source is unknown", () => {
    const unknown = { perServing: { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 }, total: { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 }, isComplete: false, source: "unknown" as const, unknownIngredientIds: [chickenIngredientId, herbsIngredientId] };
    const plan: MealPlanResult = { ...samplePlan, nutrition: unknown, dishes: [{ ...samplePlan.dishes[0]!, nutrition: unknown }] };
    const plain = text(render(planRoutes.dish(planId, dishId), plan));
    expect(plain).toContain("невідомо");
    expect(plain).not.toMatch(/(^|\s)0 ккал/);
    expect(text(render(planRoutes.result(planId), plan))).toContain("Поживність: невідомо");
  });

  it("AC-US-5.5-01 warns per ingredient when the product is missing and asks to check the label", () => {
    const plain = text(render(planRoutes.dish(planId, dishId)));
    expect(plain).toContain("Перевірте етикетку перед покупкою");
    expect(plain).toContain("зелень: товар не підібрано");
    expect(plain).not.toMatch(/безпечн(ий|о)\b/);
  });

  it("names the user's allergens as checked against, not as present in the plan", () => {
    const plan: MealPlanResult = { ...samplePlan, allergens: ["peanuts"] };
    const plain = text(render(planRoutes.shoppingList(planId), plan));
    expect(plain).toContain("Перевірено на ваші алергени: арахіс.");
    expect(plain).not.toContain("алергени в цьому плані");
  });

  it("AC-US-5.5-02 shows possible traces and unrecognised composition without a safety guarantee", () => {
    const risk = { status: "warning" as const, relevantAllergens: ["eggs" as const], warningReasons: ["possible_trace" as const, "composition_unrecognized" as const, "composition_missing" as const] };
    const plan: MealPlanResult = { ...samplePlan, matchedIngredients: samplePlan.matchedIngredients.map((item, index) => index === 0 ? { ...item, allergenRisk: risk } : item) };
    const plain = text(render(planRoutes.shoppingList(planId), plan));
    expect(plain).toContain("може містити сліди: яйця");
    expect(plain).toContain("склад не вдалося перевірити");
    expect(plain).toContain("склад товару невідомий");
    expect(plain).toContain("може бути неповною і не є медичною порадою");
  });
});

describe("product replacement (US-6.3)", () => {
  it("AC-US-6.3-01 marks substituted products, including automatic ones, on the shopping list and dish page", () => {
    expect(text(render(planRoutes.shoppingList(planId)))).toContain("заміна");
    expect(text(render(planRoutes.dish(planId, dishId)))).toContain("заміна");
  });

  it("AC-US-6.3-01 links every shopping-list item and dish ingredient to its replacement page", () => {
    const list = render(planRoutes.shoppingList(planId));
    const dish = render(planRoutes.dish(planId, dishId));
    const target = planRoutes.replacement(planId, chickenIngredientId);
    expect(list).toContain(`href="${target}"`);
    expect(dish).toContain(`href="${target}"`);
    expect(list).toContain(`href="${planRoutes.replacement(planId, herbsIngredientId)}"`);
  });

  it("AC-US-6.3-01 tells apart replacement links when one product covers the same ingredient in two dishes", () => {
    const oilA = "44444444-4444-4444-8444-444444444444";
    const oilB = "55555555-5555-4555-8555-555555555555";
    const base = samplePlan.dishes[0]!;
    const oil = (ingredientId: string) => ({ ingredientId, canonicalName: "соняшникова олія", amount: 10, unit: "ml" as const, optional: false });
    const plan: MealPlanResult = {
      ...samplePlan,
      dishes: [
        { ...base, ingredients: [...base.ingredients, oil(oilA)] },
        { ...base, dishId: "66666666-6666-4666-8666-666666666666", title: "Омлет з тунцем", ingredients: [oil(oilB)] },
      ],
      shoppingList: {
        ...samplePlan.shoppingList,
        items: [{ ...samplePlan.shoppingList.items[0]!, providerProductId: "mock-oil", name: "Олія", ingredientIds: [oilA, oilB], replacementOf: null }],
      },
    };
    const plain = text(render(planRoutes.shoppingList(planId), plan));
    expect(plain).toContain("Замінити для «соняшникова олія» (Куряче філе з гречкою та овочами)");
    expect(plain).toContain("Замінити для «соняшникова олія» (Омлет з тунцем)");
  });

  it("AC-US-6.3-01 shows the ingredient, current product, packages and the re-check explanation", () => {
    const plain = text(render(planRoutes.replacement(planId, chickenIngredientId)));
    expect(plain).toContain("Підібрати заміну");
    expect(plain).toContain("куряче філе");
    expect(plain).toContain("Стегно куряче без кістки, 450 г");
    expect(plain).toContain("2 × 450 г · потрібно 750 г · залишок 150 г · 178,00 грн");
    expect(plain).toContain("Заміна перевіряється на ваші алергени (яйця) і небажані продукти");
    expect(plain).toContain("одразу оновимо збережений план");
    expect(plain).toContain("Підібрати й замінити");
  });

  it("AC-US-6.3-03 shows an ingredient without a product honestly, without inventing one", () => {
    const plain = text(render(planRoutes.replacement(planId, herbsIngredientId)));
    expect(plain).toContain("Товар не підібрано");
    expect(plain).not.toContain("грн за уп.");
  });

  it("shows the store photo and opens the product card from the dish and replacement pages", () => {
    const photo = "https://images.silpo.ua/products/thigh.png";
    const item = samplePlan.shoppingList.items[0];
    if (!item) throw new Error("sample plan has no shopping items");
    const plan = { ...samplePlan, shoppingList: { ...samplePlan.shoppingList, items: [{ ...item, imageUrl: photo }] } };
    for (const path of [planRoutes.dish(planId, dishId), planRoutes.replacement(planId, chickenIngredientId)]) {
      const html = render(path, plan);
      expect(html).toContain(`src="${photo}"`);
      expect(html).toContain('aria-haspopup="dialog"');
    }
  });

  it("reads the photo of a Silpo plan saved without photos from the product card", () => {
    const photo = "https://images.silpo.ua/products/thigh.png";
    const item = samplePlan.shoppingList.items[0];
    if (!item) throw new Error("sample plan has no shopping items");
    const silpo = { ...samplePlan, catalog: { provider: "silpo" as const, isDemoData: false } };
    const card = { providerProductId: item.providerProductId, name: item.name, imageUrl: photo };
    const html = render(planRoutes.shoppingList(planId), silpo, (client) => client.setQueryData(productCardKey(planId, item.providerProductId), card));
    expect(html).toContain(`src="${photo}"`);
    expect(needsPhotoLookup(silpo.catalog, null)).toBe(true);
    expect(needsPhotoLookup(silpo.catalog, photo)).toBe(false);
    expect(needsPhotoLookup(samplePlan.catalog, null)).toBe(false);
  });

  it("falls back to the package icon when a product has no photo", () => {
    const html = render(planRoutes.dish(planId, dishId));
    expect(html).toContain("ingredient-photo--empty");
    expect(html).not.toContain("<img");
  });

  it("renders a not-found state for an ingredient outside the plan", () => {
    expect(text(render(planRoutes.replacement(planId, "unknown")))).toContain("Інгредієнт не знайдено");
    expect(replacementContext(samplePlan, "unknown")).toBeNull();
    expect(replacementContext(samplePlan, chickenIngredientId)?.item?.lineTotal).toBe(178);
    expect(replacementContext(samplePlan, herbsIngredientId)?.item).toBeNull();
  });
});

describe("portion resize controls (US-5.8)", () => {
  it("AC-US-5.8-01 shows the portion step and scope on result and dish pages", () => {
    for (const path of [planRoutes.result(planId), planRoutes.dish(planId, dishId)]) {
      const plain = text(render(path));
      expect(plain).toContain("Розмір порції для всього меню");
      expect(plain).toContain("−10%");
      expect(plain).toContain("+10%");
      expect(plain).toContain("стандартна порція");
    }
    expect(text(render(planRoutes.result(planId), { ...samplePlan, portion: { scale: 1.1, canMakeSmaller: true, canMakeLarger: true } }))).toContain("×1,1 (+10%)");
  });

  it("AC-US-5.8-02 disables a direction the backend reports as unavailable", () => {
    const html = render(planRoutes.result(planId), { ...samplePlan, portion: { scale: 0.5, canMakeSmaller: false, canMakeLarger: true } });
    const buttons = html.match(/<button[^>]*>(?:(?!<\/button>).)*<\/button>/g) ?? [];
    expect(buttons.find((button) => button.includes("−10%"))).toContain('disabled=""');
    expect(buttons.find((button) => button.includes("+10%"))).not.toContain('disabled=""');
    expect(text(html)).toContain("Це найменша доступна порція");
  });
});

describe("store selection (branches)", () => {
  const branches = [
    { branchId: "vasylkivska", displayName: "Сільпо, вул. Велика Васильківська", cityOrDistrict: "Голосіївський район", deliveryTypes: ["pickup" as const] },
    { branchId: "antonovycha", displayName: "Сільпо, вул. Антоновича", cityOrDistrict: "Печерський район", deliveryTypes: ["pickup" as const, "courier" as const] },
  ];

  it("lists branches from the backend with the demo-catalog note", () => {
    const plain = text(render(routes.store, samplePlan, (client) => client.setQueryData(branchesKey(""), { branches, provider: "mock", isDemoData: true })));
    expect(plain).toContain("Сільпо, вул. Антоновича");
    expect(plain).toContain("Печерський район Самовивіз Кур'єр");
    expect(plain).toContain("Магазини в центрі Києва");
    expect(plain).toContain("Демо-каталог");
  });

  it("hides the demo note for a real catalog and shows an empty state for no matches", () => {
    const real = text(render(routes.store, samplePlan, (client) => client.setQueryData(branchesKey(""), { branches, provider: "silpo", isDemoData: false })));
    expect(real).not.toContain("Демо-каталог Ціни");
    const empty = text(render(routes.store, samplePlan, (client) => client.setQueryData(branchesKey(""), { branches: [], provider: "mock", isDemoData: true })));
    expect(empty).toContain("Магазинів за цим запитом не знайдено");
  });

  it("shows a loading state and explains failures", () => {
    const loading = render(routes.store);
    expect(text(loading)).toContain("Завантажуємо магазини");
    expect(loading.match(/store-card--skeleton/g)).toHaveLength(3);
    expect(describeBranchesError(new BranchesHttpError(401, "AUTH_EXPIRED")).signIn).toBe(true);
    expect(describeBranchesError(new BranchesHttpError(424, "PROVIDER_UNAVAILABLE")).message).toContain("тимчасово недоступний");
    expect(describeBranchesError(new BranchesHttpError(429, "RATE_LIMITED")).message).toContain("Забагато запитів");
    expect(describeBranchesError(new Error("x")).signIn).toBe(false);
  });
});

describe("product price display", () => {
  function renderCard(inStock: boolean) {
    const item = samplePlan.shoppingList.items[0];
    if (!item) throw new Error("sample plan has no shopping items");
    const catalog = { provider: "silpo", isDemoData: false } as const;
    const card: ProductCard = {
      providerProductId: item.providerProductId, name: item.name, imageUrl: null, productUrl: null,
      packageSize: item.packageSize, packageUnit: item.packageUnit, price: 99, oldPrice: 105, inStock,
      stock: null, nutritionPer100g: null, composition: null, branch: { branchId: "store-1", displayName: "Сільпо, Хрещатик" },
      catalog, checkedAt: "2026-11-27T09:00:00.000Z",
    };
    const client = new QueryClient();
    client.setQueryData(productCardKey(planId, item.providerProductId), card);
    return text(renderToStaticMarkup(
      <QueryClientProvider client={client}><StaticRouter location={routes.plans}>
        <ProductCardModal open onClose={() => undefined} item={item} catalog={catalog} planId={planId} />
      </StaticRouter></QueryClientProvider>,
    ));
  }

  it("separates the live per-package price from the saved price and total", () => {
    const plain = renderCard(true);
    expect(plain).toContain("Поточна ціна 99,00 грн");
    expect(plain).toContain("Ціна в плані 89,00 грн");
    expect(plain).toContain("Сума в плані 178,00 грн");
  });

  it("shows the original plan price without implying an unavailable product has a live price", () => {
    const plain = renderCard(false);
    expect(plain).toContain("Немає в наявності");
    expect(plain).toContain("Поточна ціна недоступна");
    expect(plain).toContain("Наявність перевірено");
    expect(plain).toContain("Ціна в плані 89,00 грн");
    expect(plain).not.toContain("99,00 грн");
    expect(plain).not.toContain("105,00 грн");
  });
});

describe("settings: Silpo connection card", () => {
  const profile = { ...initialProfile, userId: "11111111-1111-4111-8111-111111111111", updatedAt: "2026-09-27T12:00:00.000Z" };
  const settings = (connection: unknown, path: string = routes.settings) => text(render(path, samplePlan, (client) => {
    client.setQueryData(["preferences"], { status: "ready", profile });
    client.setQueryData(silpoConnectionKey, connection);
  }));

  it("offers to connect and explains the demo catalog when not connected", () => {
    const plain = settings({ configured: true, connected: false, expiresAt: null });
    expect(plain).toContain("Підключення Сільпо");
    expect(plain).toContain("Підключити Сільпо");
    expect(plain).toContain("Без підключення ціни беруться з демо-каталогу");
  });

  it("shows the connected state with a disconnect action", () => {
    const plain = settings({ configured: true, connected: true, expiresAt: "2026-12-01T10:00:00.000Z" });
    expect(plain).toContain("Підключено");
    expect(plain).toContain("Відключити");
    expect(plain).not.toContain("Підключити Сільпо");
  });

  it("hides connecting when linking is not configured on the server", () => {
    const plain = settings({ configured: false, connected: false, expiresAt: null });
    expect(plain).toContain("не налаштоване");
    expect(plain).not.toContain("Підключити Сільпо");
  });

  it("shows the OAuth round-trip outcome from the query string", () => {
    expect(settings({ configured: true, connected: true, expiresAt: null }, `${routes.settings}?silpo=connected`)).toContain("Сільпо підключено");
    expect(settings({ configured: true, connected: false, expiresAt: null }, `${routes.settings}?silpo=error`)).toContain("Не вдалося підключити Сільпо");
  });
});

describe("planning progress", () => {
  it("follows the stage the backend reports; conditions are saved before its first report", () => {
    expect(planningStepFor(null)).toBe(0);
    expect(planningStepFor({ stage: "dishes", checkedVariants: 0 })).toBe(1);
    expect(planningStepFor({ stage: "products", checkedVariants: 0 })).toBe(2);
    expect(planningStepFor({ stage: "basket", checkedVariants: 7 })).toBe(PLANNING_STEPS.length - 1);
  });

  it("names the checked menus with Ukrainian plural forms", () => {
    expect(checkedVariantsLabel(1)).toBe("перевірено 1 варіант");
    expect(checkedVariantsLabel(3)).toBe("перевірено 3 варіанти");
    expect(checkedVariantsLabel(5)).toBe("перевірено 5 варіантів");
    expect(checkedVariantsLabel(12)).toBe("перевірено 12 варіантів");
    expect(checkedVariantsLabel(22)).toBe("перевірено 22 варіанти");
    expect(checkedVariantsLabel(111)).toBe("перевірено 111 варіантів");
  });
});

describe("describePlanningFailure", () => {
  it("offers sign-in on 401, condition changes on no matching dishes and retry otherwise", () => {
    expect(describePlanningFailure(new MealPlanHttpError(401, "AUTH_EXPIRED", "create")).kind).toBe("auth");
    expect(describePlanningFailure(new MealPlanHttpError(422, "NO_MATCHING_DISHES", "create")).kind).toBe("conditions");
    expect(describePlanningFailure(new MealPlanHttpError(424, "PROVIDER_UNAVAILABLE", "create")).kind).toBe("retry");
    expect(describePlanningFailure(new Error("boom")).kind).toBe("retry");
  });

  it("sends the user back to the store step when the backend does not know the branch", () => {
    const failure = describePlanningFailure(new MealPlanHttpError(400, "VALIDATION_FAILED", "create", { field: "branchId" }));
    expect(failure.kind).toBe("store");
    expect(failure.message).toContain("оберіть інший");
    expect(describePlanningFailure(new MealPlanHttpError(400, "VALIDATION_FAILED", "create", { field: "budgetPerDay" })).kind).toBe("retry");
  });
});

describe("planning precheck", () => {
  const valid = { ...initialMealPlanForm, storeId: "b1" };
  it("never submits without a store or with invalid conditions", () => {
    expect(planningBlocker({ ...valid, storeId: "" })).toBe("store");
    expect(planningBlocker({ ...valid, appliances: [] })).toBe("conditions");
    expect(planningBlocker({ ...valid, budget: Number.NaN })).toBe("conditions");
    expect(planningBlocker(valid)).toBeNull();
  });
});

describe("wizard pages", () => {
  const renderWizard = (page: ReactElement, path: string, initialForm: Partial<MealPlanForm>) => renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}><StaticRouter location={path}><MealPlanProvider initialForm={initialForm}>{page}</MealPlanProvider></StaticRouter></QueryClientProvider>,
  );

  it("shows every profile appliance on the conditions step, so none is selected out of sight", () => {
    const html = renderWizard(<ConditionsPage />, routes.conditions, { appliances: ["Мультиварка"] });
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:(?!<\/button>)[\s\S])*Мультиварка/);
    for (const label of ["Аерогриль", "Чайник", "Холодильник"]) expect(html).toContain(label);
  });

  it("does not present inputs the planner ignores as plan conditions", () => {
    const restrictions = text(renderWizard(<RestrictionsPage />, routes.restrictions, {}));
    expect(restrictions).not.toContain("Пріоритет");
    expect(restrictions).not.toContain("Додаткове побажання");
    const review = text(renderWizard(<ReviewPage />, routes.review, { priority: "Економія" }));
    expect(review).not.toContain("Економія");
  });
});

describe("store step: central stores, others by search", () => {
  const central = [
    { branchId: "khreshchatyk", displayName: "Сільпо, вул. Хрещатик", cityOrDistrict: "Київ", deliveryTypes: ["pickup" as const] },
    { branchId: "pechersk", displayName: "Сільпо, Печерськ", cityOrDistrict: "Київ", deliveryTypes: ["pickup" as const] },
  ];
  const none = { storeId: "", storeName: "", storeMeta: "" };
  const picked = { storeId: "obolon", storeName: "Сільпо, Оболонь", storeMeta: "Київ · Самовивіз" };

  it("shows the central stores as they come", () => {
    expect(storeChoices(central, none, "").map((store) => store.branchId)).toEqual(["khreshchatyk", "pechersk"]);
    expect(storeChoices(central, none, "")[0]?.meta).toBe("Київ · Самовивіз");
  });

  it("keeps a store found earlier by search on top of the central list", () => {
    expect(storeChoices(central, picked, "")[0]).toEqual({ branchId: "obolon", name: "Сільпо, Оболонь", meta: "Київ · Самовивіз", provider: null });
    expect(storeChoices(central, { ...picked, storeProvider: "silpo" }, "", "silpo")[0]?.provider).toBe("silpo");
    expect(storeChoices(central, none, "", "silpo")[0]?.provider).toBe("silpo");
    expect(storeChoices(central, picked, "")).toHaveLength(3);
  });

  it("highlights every case-insensitive match of the search text", () => {
    expect(splitByMatch("Сільпо, Печерськ", "печ")).toEqual([{ text: "Сільпо, ", match: false }, { text: "Печ", match: true }, { text: "ерськ", match: false }]);
    expect(splitByMatch("аа", "а")).toEqual([{ text: "а", match: true }, { text: "а", match: true }]);
    expect(splitByMatch("Оболонь", " ")).toEqual([{ text: "Оболонь", match: false }]);
  });

  it("does not add the picked store to search results or duplicate a central one", () => {
    expect(storeChoices(central, picked, "печ").map((store) => store.branchId)).toEqual(["khreshchatyk", "pechersk"]);
    expect(storeChoices(central, { ...picked, storeId: "pechersk" }, "")).toHaveLength(2);
  });
});
