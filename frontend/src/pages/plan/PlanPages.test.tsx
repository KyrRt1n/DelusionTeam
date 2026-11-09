import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import App from "../../App.js";
import { planRoutes } from "../../app/routes.js";
import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { dishId, planId, samplePlan } from "../../features/mealPlan/testPlan.js";
import { mealPlanKey } from "../../features/mealPlan/useMealPlanApi.js";
import { describePlanningFailure } from "./PlanningPage.js";

const render = (path: string, plan: unknown = samplePlan) => {
  const client = new QueryClient();
  client.setQueryData(mealPlanKey(planId), plan);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}><StaticRouter location={path}><App /></StaticRouter></QueryClientProvider>,
  );
};
const text = (html: string) => html.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("real plan pages", () => {
  it("shows the stored dishes with a link to each dish and to the shopping list", () => {
    const html = render(planRoutes.result(planId));
    expect(html).toContain("Куряче філе з гречкою та овочами");
    expect(html).toContain(planRoutes.dish(planId, dishId));
    expect(html).toContain(planRoutes.shoppingList(planId));
    expect(text(html)).toContain("Вечеря");
  });

  it("shows whole packages, line total, leftover and the explicit overrun", () => {
    const plain = text(render(planRoutes.shoppingList(planId)));
    expect(plain).toContain("2 × 450 г · потрібно 750 г · залишок 150 г");
    expect(plain).toContain("178,00 грн");
    expect(plain).toContain("Перевищення");
    expect(plain).toContain("Набір перевищує бюджет на 28,00 грн");
    expect(plain).toContain("Замінено на дешевший товар");
  });

  it("flags a missing product and does not call the sum a full receipt", () => {
    const plain = text(render(planRoutes.shoppingList(planId)));
    expect(plain).toContain("Немає в магазині зелень");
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

  it("renders explicit states for an unknown dish and a missing plan", () => {
    expect(text(render(planRoutes.dish(planId, "nope")))).toContain("Страву не знайдено");
    expect(text(render(planRoutes.result(planId), null))).toContain("План не знайдено");
  });

  it("shows the loading state while the plan is being read", () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}><StaticRouter location={planRoutes.result(planId)}><App /></StaticRouter></QueryClientProvider>,
    );
    expect(text(html)).toContain("Завантажуємо план");
  });
});

describe("describePlanningFailure", () => {
  it("offers sign-in on 401, condition changes on no matching dishes and retry otherwise", () => {
    expect(describePlanningFailure(new MealPlanHttpError(401, "AUTH_EXPIRED", "create")).kind).toBe("auth");
    expect(describePlanningFailure(new MealPlanHttpError(422, "NO_MATCHING_DISHES", "create")).kind).toBe("conditions");
    expect(describePlanningFailure(new MealPlanHttpError(424, "PROVIDER_UNAVAILABLE", "create")).kind).toBe("retry");
    expect(describePlanningFailure(new Error("boom")).kind).toBe("retry");
  });
});
