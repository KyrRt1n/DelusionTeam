import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Children, isValidElement, type ButtonHTMLAttributes, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { routes } from "../../app/routes.js";
import { initialMealPlanForm } from "../../features/mealPlan/demoData.js";
import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { MealPlanProvider } from "../../features/mealPlan/MealPlanProvider.js";
import type { MealPlanForm } from "../../features/mealPlan/types.js";
import PlanningPage from "./PlanningPage.js";

// No DOM library is installed, so the page is rendered to markup and the click handlers it hands to Button are
// collected by label and called directly; navigate and the create mutation are spies.
const navigate = vi.fn();
const mutate = vi.fn();
const plan: { isError: boolean; error: unknown } = { isError: false, error: null };
const clicks = new Map<string, () => void>();

vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));

vi.mock("../../features/mealPlan/useMealPlanApi.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../features/mealPlan/useMealPlanApi.js")>()),
  useCreatePlan: () => ({ mutate, isPending: false, isError: plan.isError, error: plan.error }),
}));

const label = (node: ReactNode): string => Children.toArray(node).map((child) => {
  if (typeof child === "string" || typeof child === "number") return String(child);
  return isValidElement<{ children?: ReactNode }>(child) ? label(child.props.children) : "";
}).join("").trim();

vi.mock("../../components/ui/Button.js", () => ({
  Button: ({ children, onClick }: ButtonHTMLAttributes<HTMLButtonElement>) => {
    if (onClick) clicks.set(label(children), () => onClick({} as Parameters<typeof onClick>[0]));
    return <button type="button">{children}</button>;
  },
}));

const valid: Partial<MealPlanForm> = { ...initialMealPlanForm, storeId: "b1" };

const renderFailure = (error: unknown, form: Partial<MealPlanForm> = valid) => {
  plan.isError = true;
  plan.error = error;
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <StaticRouter location={routes.planning}><MealPlanProvider initialForm={form}><PlanningPage /></MealPlanProvider></StaticRouter>
    </QueryClientProvider>,
  );
};

const click = (name: string) => {
  const handler = clicks.get(name);
  if (!handler) throw new Error(`no button "${name}"; rendered: ${[...clicks.keys()].join(", ")}`);
  handler();
};

beforeEach(() => {
  navigate.mockReset();
  mutate.mockReset();
  clicks.clear();
  plan.isError = false;
  plan.error = null;
});

describe("planning failure screen", () => {
  it("offers the store step, not a retry, when the backend does not know the branch", () => {
    renderFailure(new MealPlanHttpError(400, "VALIDATION_FAILED", "create", { field: "branchId" }));
    expect(clicks.has("Обрати магазин")).toBe(true);
    expect(clicks.has("Спробувати ще раз")).toBe(false);
    click("Обрати магазин");
    expect(navigate).toHaveBeenCalledWith(routes.store, expect.objectContaining({ replace: true }));
  });

  it("replaces /plan/creating in history from every way off the screen, so Back cannot resend the plan", () => {
    renderFailure(new MealPlanHttpError(422, "NO_MATCHING_DISHES", "create", {
      suggestions: [{ kind: "increase_time", maxCookingMinutes: 90, recipeCount: 3 }],
    }));
    for (const name of ["До перевірки", "Змінити умови", "Застосувати"]) click(name);
    expect(navigate).toHaveBeenCalledWith(routes.review, expect.objectContaining({ replace: true }));
    expect(navigate).toHaveBeenCalledWith(routes.conditions, expect.objectContaining({ replace: true }));
    for (const call of navigate.mock.calls) expect(call[1]).toMatchObject({ replace: true });
    expect(mutate).not.toHaveBeenCalled();
  });

  it("sends invalid conditions back to the conditions step instead of submitting them", () => {
    renderFailure(new Error("offline"), { ...valid, appliances: [] });
    click("Спробувати ще раз");
    expect(mutate).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(routes.conditions, { replace: true, state: { validateConditions: true } });
  });

  it("sends a draft without a store back to the store step instead of submitting it", () => {
    renderFailure(new Error("offline"), { ...valid, storeId: "" });
    click("Спробувати ще раз");
    expect(mutate).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(routes.store, { replace: true });
  });

  it("submits a valid draft on retry", () => {
    renderFailure(new Error("offline"));
    click("Спробувати ще раз");
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });
});
