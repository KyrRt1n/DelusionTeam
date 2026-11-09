// Shared fixture for meal-plan tests: a response shaped like POST/GET /api/meal-plans.
import type { MealPlanResult } from "./mealPlanClient.js";

export const planId = "b6a1e2c4-2f1a-4c3e-9a8b-1d2e3f4a5b6c";
export const dishId = "11111111-1111-4111-8111-111111111111";

export const samplePlan: MealPlanResult = {
  mealPlanId: planId,
  status: "over_budget",
  createdAt: "2026-11-09T10:00:00.000Z",
  servings: 2,
  dishes: [
    {
      dishId,
      title: "Куряче філе з гречкою та овочами",
      mealSlot: "dinner",
      requiredAppliances: ["stove"],
      minutes: 25,
      ingredients: [
        { ingredientId: "i-chicken", canonicalName: "куряче філе", amount: 750, unit: "g", optional: false },
        { ingredientId: "i-herbs", canonicalName: "зелень", amount: 20, unit: "g", optional: true },
      ],
      steps: [{ order: 1, instruction: "Обсмажте філе до готовності." }],
      containsAllergens: ["eggs"],
    },
  ],
  matchedIngredients: [
    {
      dishId,
      ingredientId: "i-chicken",
      replacementOf: "mock-chicken-fillet-500",
      match: {
        ingredientId: "i-chicken",
        providerProductId: "mock-chicken-thigh-450",
        name: "Стегно куряче без кістки, 450 г",
        packageSize: 450,
        packageUnit: "g",
        quantity: 2,
        price: 89,
        inStock: true,
        checkedAt: "2026-11-09T10:00:00.000Z",
      },
    },
    { dishId, ingredientId: "i-herbs", replacementOf: null, match: null },
  ],
  shoppingList: {
    items: [
      {
        providerProductId: "mock-chicken-thigh-450",
        name: "Стегно куряче без кістки, 450 г",
        packageSize: 450,
        packageUnit: "g",
        quantity: 2,
        price: 89,
        lineTotal: 178,
        baseUnit: "g",
        requiredAmount: 750,
        purchasedAmount: 900,
        leftoverAmount: 150,
        ingredientIds: ["i-chicken"],
        replacementOf: "mock-chicken-fillet-500",
      },
    ],
    missingIngredientIds: ["i-herbs"],
    isComplete: false,
  },
  summary: { totalPrice: 178, budget: 150, isOverBudget: true, overBudgetBy: 28 },
};
