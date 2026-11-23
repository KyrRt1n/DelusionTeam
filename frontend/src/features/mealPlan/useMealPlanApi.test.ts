import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import type { MealPlanResult } from "./mealPlanClient.js";
import { chickenIngredientId, planId, samplePlan } from "./testPlan.js";
import { mealPlanKey, mealPlanListKey, replaceMutationOptions, resizeMutationOptions } from "./useMealPlanApi.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup() {
  const client = new QueryClient();
  client.setQueryData(mealPlanKey(planId), samplePlan);
  client.setQueryData(mealPlanListKey, []);
  return client;
}

describe("plan update mutations share the plan cache", () => {
  it("AC-US-5.8-01 puts the resized plan into the cache every plan page reads and refreshes the saved list", async () => {
    const client = setup();
    const larger: MealPlanResult = { ...samplePlan, portion: { scale: 1.3, canMakeSmaller: true, canMakeLarger: true }, summary: { ...samplePlan.summary, totalPrice: 267 } };
    const observer = new MutationObserver(client, resizeMutationOptions(client, planId, vi.fn().mockResolvedValue(json(larger))));
    await observer.mutate("larger");
    expect(client.getQueryData(mealPlanKey(planId))).toEqual(larger);
    expect(client.getQueryState(mealPlanListKey)?.isInvalidated).toBe(true);
  });

  it("AC-US-5.8-03 keeps the previous numbers when the resize fails", async () => {
    const client = setup();
    const observer = new MutationObserver(client, resizeMutationOptions(client, planId, vi.fn().mockResolvedValue(json({ error: { code: "PROVIDER_UNAVAILABLE", message: "x" } }, 424))));
    await expect(observer.mutate("smaller")).rejects.toMatchObject({ status: 424 });
    expect(client.getQueryData(mealPlanKey(planId))).toBe(samplePlan);
    expect(observer.getCurrentResult().isError).toBe(true);
  });

  it("AC-US-6.3-01 stores the replaced plan with the replacement marker", async () => {
    const client = setup();
    const replaced: MealPlanResult = { ...samplePlan, summary: { ...samplePlan.summary, totalPrice: 150, isOverBudget: false, overBudgetBy: 0 } };
    const observer = new MutationObserver(client, replaceMutationOptions(client, planId, vi.fn().mockResolvedValue(json(replaced))));
    await observer.mutate(chickenIngredientId);
    expect(client.getQueryData(mealPlanKey(planId))).toEqual(replaced);
  });

  it("AC-US-6.3-03 leaves the displayed plan untouched when no suitable replacement exists", async () => {
    const client = setup();
    const notFound = json({ error: { code: "PRODUCT_NOT_FOUND", message: "x", details: { ingredientId: chickenIngredientId } } }, 404);
    const observer = new MutationObserver(client, replaceMutationOptions(client, planId, vi.fn().mockResolvedValue(notFound)));
    await expect(observer.mutate(chickenIngredientId)).rejects.toMatchObject({ code: "PRODUCT_NOT_FOUND" });
    expect(client.getQueryData(mealPlanKey(planId))).toBe(samplePlan);
  });
});
