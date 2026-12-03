import { describe, expect, it, vi } from "vitest";

import {
  confirmCart,
  createMealPlan,
  parseServerEvents,
  deleteMealPlan,
  getDishAlternatives,
  getMealPlan,
  getProductCard,
  isMealPlanListItem,
  isMealPlanResult,
  isProductCard,
  listMealPlans,
  MealPlanHttpError,
  replaceDish,
  replaceProduct,
  resizeMealPlan,
  type ProductCard,
} from "./mealPlanClient.js";
import { chickenIngredientId, dishId, planId, sampleListItem, samplePlan } from "./testPlan.js";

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

  it("reads streamed progress and the final plan, even when events arrive split across chunks", async () => {
    const text = [
      'event: progress\ndata: {"stage":"dishes","checkedVariants":0}\n\n',
      'event: progress\ndata: {"stage":"basket","checkedVariants":2}\n\n',
      'event: progress\ndata: {"stage":"nonsense","checkedVariants":1}\n\n',
      `event: plan\ndata: ${JSON.stringify(samplePlan)}\n\n`,
    ].join("");
    const bytes = new TextEncoder().encode(text);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let index = 0; index < bytes.length; index += 17) controller.enqueue(bytes.slice(index, index + 17));
        controller.close();
      },
    });
    const request = vi.fn().mockResolvedValue(new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
    const progress = vi.fn();
    expect(await createMealPlan("vasylkivska", request, progress)).toEqual(samplePlan);
    expect(progress.mock.calls.map(([value]) => value)).toEqual([
      { stage: "dishes", checkedVariants: 0 },
      { stage: "basket", checkedVariants: 2 },
    ]);
    expect(new Headers(request.mock.calls[0]?.[1]?.headers).get("accept")).toContain("text/event-stream");
  });

  it("turns a streamed error into the same MealPlanHttpError as a JSON failure", async () => {
    const stream = (text: string) => new Response(text, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    const failed = 'event: error\ndata: {"status":422,"error":{"code":"NO_MATCHING_DISHES","message":"x","details":{"suggestions":[]}}}\n\n';
    await expect(createMealPlan("vasylkivska", vi.fn().mockResolvedValue(stream(failed))))
      .rejects.toMatchObject({ status: 422, code: "NO_MATCHING_DISHES", details: { suggestions: [] } });
    await expect(createMealPlan("vasylkivska", vi.fn().mockResolvedValue(stream('event: progress\ndata: {"stage":"dishes","checkedVariants":0}\n\n'))))
      .rejects.toThrow("Invalid meal plan response");
  });

  it("splits server events and keeps an unfinished tail", () => {
    expect(parseServerEvents("event: a\r\ndata: 1\r\n\r\nevent: b\ndata: 2")).toEqual({ events: [{ event: "a", data: "1" }], rest: "event: b\ndata: 2" });
  });

  it("accepts persisted provenance and validates the optional fallback reason", () => {
    const saved = { ...samplePlan, dishes: samplePlan.dishes.map((dish) => ({ ...dish, source: "template" })) };
    expect(isMealPlanResult({ ...saved, generation: { status: "fallback", attempts: 2, reason: "duplicates" } })).toBe(true);
    expect(isMealPlanResult({ ...saved, generation: { status: "fallback", attempts: 1 } })).toBe(false);
    expect(isMealPlanResult({ ...saved, generation: { status: "completed", attempts: 3 } })).toBe(false);
    expect(isMealPlanResult({ ...saved, dishes: [{ ...saved.dishes[0]!, source: "manual-entry" }] })).toBe(false);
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

  it("AC-US-5.4-02 rejects nutrition without a source or with negative values instead of rendering zeros", () => {
    const withoutSource: Partial<typeof samplePlan.nutrition> = { ...samplePlan.nutrition };
    delete withoutSource.source;
    expect(isMealPlanResult({ ...samplePlan, nutrition: withoutSource })).toBe(false);
    expect(isMealPlanResult({ ...samplePlan, nutrition: { ...samplePlan.nutrition, source: "llm" } })).toBe(false);
    expect(isMealPlanResult({ ...samplePlan, nutrition: { ...samplePlan.nutrition, perServing: { ...samplePlan.nutrition.perServing, kcal: -1 } } })).toBe(false);
  });

  it("accepts a dish recipe source only as a named https link", () => {
    const withSource = (attribution: unknown) => ({ ...samplePlan, dishes: [{ ...samplePlan.dishes[0]!, attribution }] });
    expect(isMealPlanResult(withSource({ name: "Євген Клопотенко", url: "https://klopotenko.com/x/" }))).toBe(true);
    expect(isMealPlanResult(withSource(null))).toBe(true);
    expect(isMealPlanResult(withSource({ name: "x", url: "javascript:alert(1)" }))).toBe(false);
    expect(isMealPlanResult(withSource({ name: "x", url: "http://klopotenko.com/x/" }))).toBe(false);
    expect(isMealPlanResult(withSource({ name: "", url: "https://klopotenko.com/x/" }))).toBe(false);
  });

  it("AC-US-5.5-01 rejects an unknown allergen warning reason or allergen value", () => {
    const [first, second] = samplePlan.matchedIngredients;
    const bad = { ...first!, allergenRisk: { status: "warning", relevantAllergens: ["eggs"], warningReasons: ["looks_safe"] } };
    expect(isMealPlanResult({ ...samplePlan, matchedIngredients: [bad, second] })).toBe(false);
    expect(isMealPlanResult({ ...samplePlan, allergens: ["mushrooms"] })).toBe(false);
  });

  it("requires catalog, portion and timestamps of the extended result", () => {
    expect(isMealPlanResult({ ...samplePlan, catalog: { provider: "atb", isDemoData: false } })).toBe(false);
    expect(isMealPlanResult({ ...samplePlan, portion: { scale: 1, canMakeSmaller: "yes", canMakeLarger: true } })).toBe(false);
    expect(isMealPlanResult({ ...samplePlan, updatedAt: "yesterday" })).toBe(false);
  });

  it("AC-US-5.7-01 lists own saved plans with a credentialed GET and validates every item", async () => {
    const request = vi.fn().mockResolvedValue(json([sampleListItem]));
    expect(await listMealPlans(50, request)).toEqual([sampleListItem]);
    expect(request).toHaveBeenCalledWith("/api/meal-plans?limit=50", { credentials: "include" });
    expect(isMealPlanListItem({ ...sampleListItem, dishTitles: "x" })).toBe(false);
    await expect(listMealPlans(50, vi.fn().mockResolvedValue(json([{ ...sampleListItem, totalPrice: "1" }])))).rejects.toThrow("Invalid meal plan list response");
  });

  it("AC-US-5.7-02 returns an empty list as-is and maps 401 to an auth error", async () => {
    expect(await listMealPlans(10, vi.fn().mockResolvedValue(json([])))).toEqual([]);
    await expect(listMealPlans(10, vi.fn().mockResolvedValue(json({ error: { code: "AUTH_EXPIRED", message: "x" } }, 401)))).rejects.toMatchObject({ status: 401, code: "AUTH_EXPIRED" });
  });

  it("AC-US-6.3-01 asks for a replacement with ingredientId and action=replace", async () => {
    const replaced = { ...samplePlan, updatedAt: "2026-11-10T10:00:00.000Z" };
    const request = vi.fn().mockResolvedValue(json(replaced));
    expect(await replaceProduct(planId, chickenIngredientId, request)).toEqual(replaced);
    expect(request).toHaveBeenCalledWith(`/api/meal-plans/${planId}/recalculate`, expect.objectContaining({
      method: "POST", credentials: "include", body: JSON.stringify({ ingredientId: chickenIngredientId, action: "replace" }),
    }));
  });

  it("AC-US-6.3-03 surfaces PRODUCT_NOT_FOUND with its details when no replacement is suitable", async () => {
    const request = vi.fn().mockResolvedValue(json({ error: { code: "PRODUCT_NOT_FOUND", message: "x", details: { ingredientId: chickenIngredientId } } }, 404));
    const error = await replaceProduct(planId, chickenIngredientId, request).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(MealPlanHttpError);
    expect(error).toMatchObject({ status: 404, code: "PRODUCT_NOT_FOUND", details: { ingredientId: chickenIngredientId } });
  });

  it("AC-US-5.8-01 resizes with the direction only and returns the recomputed plan", async () => {
    const larger = { ...samplePlan, portion: { scale: 1.3, canMakeSmaller: true, canMakeLarger: true } };
    const request = vi.fn().mockResolvedValue(json(larger));
    expect(await resizeMealPlan(planId, "larger", request)).toEqual(larger);
    expect(request).toHaveBeenCalledWith(`/api/meal-plans/${planId}/resize`, expect.objectContaining({ method: "POST", body: JSON.stringify({ direction: "larger" }) }));
  });

  it("AC-US-5.8-03 rejects a failed or partial resize instead of returning numbers", async () => {
    const limit = vi.fn().mockResolvedValue(json({ error: { code: "VALIDATION_FAILED", message: "x", details: { field: "direction", reason: "limit" } } }, 400));
    await expect(resizeMealPlan(planId, "smaller", limit)).rejects.toMatchObject({ status: 400, details: { reason: "limit" } });
    const partial = vi.fn().mockResolvedValue(json({ ...samplePlan, shoppingList: undefined }));
    await expect(resizeMealPlan(planId, "smaller", partial)).rejects.toThrow("Invalid meal plan response");
  });
});

describe("product card and deletion", () => {
  const card: ProductCard = {
    providerProductId: "1ed0:moloko-837449",
    name: "Молоко пастеризоване 2,5%",
    imageUrl: "https://images.silpo.ua/v2/products/500x500/webp/milk.png",
    productUrl: "https://silpo.ua/product/moloko-837449",
    packageSize: 840,
    packageUnit: "g",
    price: 56.9,
    oldPrice: 74.99,
    inStock: true,
    stock: { amount: 16, unit: "pcs" },
    nutritionPer100g: { kcal: 53, proteinG: 2.9, fatG: 2.5, carbsG: 4.7 },
    composition: null,
    branch: { branchId: "branch-1", displayName: "Сільпо, вул. Прикладна, 1" },
    catalog: { provider: "silpo", isDemoData: false },
    checkedAt: "2026-11-21T07:00:00.000Z",
  };

  it("loads the card of a plan product with an encoded product id", async () => {
    const request = vi.fn().mockResolvedValue(json(card));
    expect(await getProductCard(planId, card.providerProductId, request)).toEqual(card);
    expect(request.mock.calls[0]?.[0]).toBe(`/api/meal-plans/${planId}/products/1ed0%3Amoloko-837449`);
  });

  it("accepts a card without photo, stock or discount and rejects non-https links", () => {
    expect(isProductCard({ ...card, imageUrl: null, productUrl: null, stock: null, oldPrice: null, nutritionPer100g: null })).toBe(true);
    expect(isProductCard({ ...card, imageUrl: "javascript:alert(1)" })).toBe(false);
    expect(isProductCard({ ...card, imageUrl: "http://images.silpo.ua/a.png" })).toBe(false);
    expect(isProductCard({ ...card, stock: { amount: -1, unit: "pcs" } })).toBe(false);
  });

  it("reports a card error with its code", async () => {
    const request = vi.fn().mockResolvedValue(json({ error: { code: "PROVIDER_UNAVAILABLE", message: "x" } }, 424));
    await expect(getProductCard(planId, "x", request)).rejects.toMatchObject({ status: 424, code: "PROVIDER_UNAVAILABLE" });
  });

  it("deletes a plan; an already missing plan is not an error", async () => {
    await expect(deleteMealPlan(planId, vi.fn().mockResolvedValue(new Response(null, { status: 204 })))).resolves.toBeUndefined();
    await expect(deleteMealPlan(planId, vi.fn().mockResolvedValue(json({ error: { code: "MEAL_PLAN_NOT_FOUND", message: "x" } }, 404))))
      .resolves.toBeUndefined();
    await expect(deleteMealPlan(planId, vi.fn().mockResolvedValue(json({ error: { code: "AUTH_EXPIRED", message: "x" } }, 401))))
      .rejects.toBeInstanceOf(MealPlanHttpError);
  });
});

describe("dish replacement (US-5.1)", () => {
  const alternative = { recipeId: "rice-veg", title: "Рис з овочами", mealSlot: "dinner", minutes: 15, requiredAppliances: ["microwave"], estimatedCost: 112.5, attribution: null };

  it("loads alternatives for a dish and rejects a malformed answer", async () => {
    const request = vi.fn().mockResolvedValue(json({ alternatives: [alternative] }));
    expect(await getDishAlternatives(planId, dishId, request)).toEqual([alternative]);
    expect(request.mock.calls[0]?.[0]).toBe(`/api/meal-plans/${planId}/dishes/${dishId}/alternatives`);
    const broken = vi.fn().mockResolvedValue(json({ alternatives: [{ ...alternative, estimatedCost: -1 }] }));
    await expect(getDishAlternatives(planId, dishId, broken)).rejects.toBeInstanceOf(MealPlanHttpError);
  });

  it("posts the chosen recipe and reads the updated plan", async () => {
    const request = vi.fn().mockResolvedValue(json(samplePlan));
    expect(await replaceDish(planId, dishId, "rice-veg", request)).toEqual(samplePlan);
    const [url, init] = request.mock.calls[0] ?? [];
    expect(url).toBe(`/api/meal-plans/${planId}/dishes/${dishId}/replace`);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ recipeId: "rice-veg" });
  });
});

describe("Safe-Write cart confirmation", () => {
  const cart = { cartId: "demo-cart-1", items: [{ providerProductId: "p1", quantity: 2, priceAtConfirmation: 89 }], totalPrice: 178, warnings: [], confirmedAt: "2026-12-02T08:00:00.000Z" };

  it("sends exactly the literal confirmation and validates the cart", async () => {
    const request = vi.fn().mockResolvedValue(json(cart));
    expect(await confirmCart(planId, true, request)).toEqual(cart);
    const [url, init] = request.mock.calls[0] ?? [];
    expect(url).toBe(`/api/meal-plans/${planId}/cart/confirm`);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ confirmed: true });
    const broken = vi.fn().mockResolvedValue(json({ ...cart, items: [{ providerProductId: "p1", quantity: 0, priceAtConfirmation: 1 }] }));
    await expect(confirmCart(planId, true, broken)).rejects.toBeInstanceOf(MealPlanHttpError);
  });
});
