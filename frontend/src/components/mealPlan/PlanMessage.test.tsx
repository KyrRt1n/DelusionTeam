import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { samplePlan } from "../../features/mealPlan/testPlan.js";
import { planQueryMessage } from "./PlanMessage.js";

const base = { isPending: false, isError: false, error: null, data: undefined };
const html = (node: ReturnType<typeof planQueryMessage>) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}><StaticRouter location="/">{node}</StaticRouter></QueryClientProvider>,
);

describe("plan page states", () => {
  it("keeps the loaded plan on screen when a background refetch fails", () => {
    expect(planQueryMessage({ ...base, isError: true, error: new MealPlanHttpError(503, "PROVIDER_UNAVAILABLE", "load"), data: samplePlan })).toBeNull();
  });

  it("shows the error page only when no plan is loaded", () => {
    expect(html(planQueryMessage({ ...base, isError: true, error: new Error("offline") }))).toContain("Не вдалося завантажити план");
  });

  it("asks to sign in on 401 even with a cached plan", () => {
    expect(html(planQueryMessage({ ...base, isError: true, error: new MealPlanHttpError(401, "AUTH_EXPIRED", "load"), data: samplePlan }))).toContain("Потрібен вхід");
  });
});
