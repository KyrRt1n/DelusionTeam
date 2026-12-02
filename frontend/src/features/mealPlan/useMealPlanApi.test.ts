import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import type { MealPlanListItem, MealPlanResult } from "./mealPlanClient.js";
import { chickenIngredientId, planId, sampleListItem, samplePlan } from "./testPlan.js";
import { deleteMutationOptions, dishAlternativesKey, mealPlanKey, mealPlanListKey, productCardKey, replaceDishMutationOptions, replaceMutationOptions, resizeMutationOptions } from "./useMealPlanApi.js";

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
    const larger: MealPlanResult = { ...samplePlan, portion: { scale: 1.1, canMakeSmaller: true, canMakeLarger: true }, summary: { ...samplePlan.summary, totalPrice: 267 } };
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

describe("concurrent plan updates", () => {
  it("keeps the newer cached plan when an older mutation response arrives last", async () => {
    const client = setup();
    const replaced: MealPlanResult = { ...samplePlan, updatedAt: "2026-11-09T10:00:02.000Z", portion: { scale: 1.1, canMakeSmaller: true, canMakeLarger: true } };
    const resized: MealPlanResult = { ...samplePlan, updatedAt: "2026-11-09T10:00:01.000Z", portion: { scale: 1.1, canMakeSmaller: true, canMakeLarger: true } };
    await new MutationObserver(client, replaceDishMutationOptions(client, planId, vi.fn().mockResolvedValue(json(replaced)))).mutate({ dishId: "d", recipeId: "r" });
    await new MutationObserver(client, resizeMutationOptions(client, planId, vi.fn().mockResolvedValue(json(resized)))).mutate("larger");
    expect(client.getQueryData(mealPlanKey(planId))).toEqual(replaced);
  });

  it("drops cached dish alternatives after a resize or a product replacement: their cost depends on the plan", async () => {
    const client = setup();
    const alternativesKey = [...dishAlternativesKey(planId), "dish-1"];
    client.setQueryData(alternativesKey, []);
    const newer: MealPlanResult = { ...samplePlan, updatedAt: "2026-11-09T10:00:05.000Z" };
    await new MutationObserver(client, resizeMutationOptions(client, planId, vi.fn().mockResolvedValue(json(newer)))).mutate("larger");
    expect(client.getQueryState(alternativesKey)?.isInvalidated).toBe(true);

    client.setQueryData(alternativesKey, []);
    await new MutationObserver(client, replaceMutationOptions(client, planId, vi.fn().mockResolvedValue(json(newer)))).mutate(chickenIngredientId);
    expect(client.getQueryState(alternativesKey)?.isInvalidated).toBe(true);
  });
});

describe("plan deletion", () => {
  const listItem = (mealPlanId: string): MealPlanListItem => ({ ...sampleListItem, mealPlanId });

  it("removes the plan from the list and drops every cached page of it", async () => {
    const client = setup();
    const other = "0b8f3c2a-1d4e-4f5a-9b6c-7d8e9f0a1b2c";
    client.setQueryData(mealPlanListKey, [listItem(planId), listItem(other)]);
    client.setQueryData(productCardKey(planId, "mock-rice-1000"), { name: "Рис" });
    const request = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const observer = new MutationObserver(client, deleteMutationOptions(client, request));
    await observer.mutate(planId);
    expect(request).toHaveBeenCalledWith(`/api/meal-plans/${planId}`, { method: "DELETE", credentials: "include" });
    expect(client.getQueryData<MealPlanListItem[]>(mealPlanListKey)?.map((item) => item.mealPlanId)).toEqual([other]);
    expect(client.getQueryData(mealPlanKey(planId))).toBeUndefined();
    expect(client.getQueryData(productCardKey(planId, "mock-rice-1000"))).toBeUndefined();
  });

  it("keeps the plan when deletion fails", async () => {
    const client = setup();
    client.setQueryData(mealPlanListKey, [listItem(planId)]);
    const failing = vi.fn().mockResolvedValue(json({ error: { code: "INTERNAL_ERROR", message: "x" } }, 500));
    const observer = new MutationObserver(client, deleteMutationOptions(client, failing));
    await expect(observer.mutate(planId)).rejects.toMatchObject({ status: 500 });
    expect(client.getQueryData<MealPlanListItem[]>(mealPlanListKey)).toHaveLength(1);
    expect(client.getQueryData(mealPlanKey(planId))).toBe(samplePlan);
  });
});
