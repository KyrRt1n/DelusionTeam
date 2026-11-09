import { describe, expect, it, vi } from "vitest";

import { createMealPlan, getMealPlan, isMealPlanResult, MealPlanHttpError } from "./mealPlanClient.js";
import { planId, samplePlan } from "./testPlan.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("mealPlanClient", () => {
  it("accepts the documented response shape and rejects broken ones", () => {
    expect(isMealPlanResult(samplePlan)).toBe(true);
    expect(isMealPlanResult({ ...samplePlan, summary: { ...samplePlan.summary, totalPrice: "178" } })).toBe(false);
    expect(isMealPlanResult({ ...samplePlan, shoppingList: { items: [{}], missingIngredientIds: [], isComplete: true } })).toBe(false);
    expect(isMealPlanResult(null)).toBe(false);
    const item = samplePlan.shoppingList.items[0]!;
    expect(isMealPlanResult({ ...samplePlan, shoppingList: { ...samplePlan.shoppingList, items: [{ ...item, packageUnit: "stone" }] } })).toBe(false);
    expect(isMealPlanResult({ ...samplePlan, dishes: [{ ...samplePlan.dishes[0]!, mealSlot: "brunch" }] })).toBe(false);
  });

  it("creates a plan with a credentialed POST that carries only the branch id", async () => {
    const request = vi.fn().mockResolvedValue(json(samplePlan, 201));
    expect(await createMealPlan("vasylkivska", request)).toEqual(samplePlan);
    expect(request).toHaveBeenCalledWith("/api/meal-plans", expect.objectContaining({ method: "POST", credentials: "include", body: JSON.stringify({ branchId: "vasylkivska" }) }));
  });

  it("surfaces status and error code of a failed creation", async () => {
    const request = vi.fn().mockResolvedValue(json({ error: { code: "NO_MATCHING_DISHES", message: "x" } }, 422));
    await expect(createMealPlan("vasylkivska", request)).rejects.toMatchObject({ status: 422, code: "NO_MATCHING_DISHES" });
    const unauthorized = vi.fn().mockResolvedValue(new Response("not json", { status: 401 }));
    await expect(createMealPlan("vasylkivska", unauthorized)).rejects.toBeInstanceOf(MealPlanHttpError);
  });

  it("rejects a malformed success body instead of rendering it", async () => {
    await expect(createMealPlan("vasylkivska", vi.fn().mockResolvedValue(json({ mealPlanId: "x" }, 201)))).rejects.toThrow("Invalid meal plan response");
  });

  it("loads a plan and treats 404 as a missing plan", async () => {
    const request = vi.fn().mockResolvedValue(json(samplePlan));
    expect(await getMealPlan(planId, request)).toEqual(samplePlan);
    expect(request).toHaveBeenCalledWith(`/api/meal-plans/${planId}`, { credentials: "include" });
    expect(await getMealPlan(planId, vi.fn().mockResolvedValue(json({ error: { code: "MEAL_PLAN_NOT_FOUND" } }, 404)))).toBeNull();
    await expect(getMealPlan(planId, vi.fn().mockResolvedValue(json({}, 401)))).rejects.toMatchObject({ status: 401 });
  });
});
