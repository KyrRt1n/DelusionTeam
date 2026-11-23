// Shared fixture for meal-plan tests: a response shaped like POST/GET /api/meal-plans.
import type { MealPlanListItem, MealPlanResult, NutritionTotals } from "./mealPlanClient.js";

export const planId = "b6a1e2c4-2f1a-4c3e-9a8b-1d2e3f4a5b6c";
export const dishId = "11111111-1111-4111-8111-111111111111";
export const chickenIngredientId = "22222222-2222-4222-8222-222222222222";
export const herbsIngredientId = "33333333-3333-4333-8333-333333333333";

const incompleteNutrition: NutritionTotals = {
  perServing: { kcal: 310, proteinG: 41.5, fatG: 12, carbsG: 0 },
  total: { kcal: 620, proteinG: 83, fatG: 24, carbsG: 0 },
  isComplete: false,
  source: "product",
  unknownIngredientIds: [herbsIngredientId],
};

export const samplePlan: MealPlanResult = {
  mealPlanId: planId,
  status: "over_budget",
  createdAt: "2026-11-09T10:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
  branchId: "vasylkivska",
  catalog: { provider: "mock", isDemoData: true },
  servings: 2,
  portion: { scale: 1, canMakeSmaller: true, canMakeLarger: true },
  allergens: ["eggs"],
  nutrition: incompleteNutrition,
  dishes: [
    {
      dishId,
      title: "Куряче філе з гречкою та овочами",
      mealSlot: "dinner",
      requiredAppliances: ["stove"],
      minutes: 25,
      ingredients: [
        { ingredientId: chickenIngredientId, canonicalName: "куряче філе", amount: 750, unit: "g", optional: false },
        { ingredientId: herbsIngredientId, canonicalName: "зелень", amount: 20, unit: "g", optional: true },
      ],
      steps: [{ order: 1, instruction: "Обсмажте філе до готовності." }],
      containsAllergens: ["eggs"],
      nutrition: incompleteNutrition,
    },
  ],
  matchedIngredients: [
    {
      dishId,
      ingredientId: chickenIngredientId,
      replacementOf: "mock-chicken-fillet-500",
      match: {
        ingredientId: chickenIngredientId,
        providerProductId: "mock-chicken-thigh-450",
        name: "Стегно куряче без кістки, 450 г",
        packageSize: 450,
        packageUnit: "g",
        quantity: 2,
        price: 89,
        inStock: true,
        checkedAt: "2026-11-09T10:00:00.000Z",
      },
      nutrition: { source: "product", perServing: { kcal: 310, proteinG: 41.5, fatG: 12, carbsG: 0 } },
      allergenRisk: { status: "warning", relevantAllergens: ["eggs"], warningReasons: ["possible_trace"] },
    },
    {
      dishId,
      ingredientId: herbsIngredientId,
      replacementOf: null,
      match: null,
      nutrition: { source: "unknown", perServing: null },
      allergenRisk: { status: "warning", relevantAllergens: ["eggs"], warningReasons: ["product_not_matched"] },
    },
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
        ingredientIds: [chickenIngredientId],
        replacementOf: "mock-chicken-fillet-500",
      },
    ],
    missingIngredientIds: [herbsIngredientId],
    isComplete: false,
  },
  summary: { totalPrice: 178, budget: 150, isOverBudget: true, overBudgetBy: 28 },
};

export const sampleListItem: MealPlanListItem = {
  mealPlanId: planId,
  status: "over_budget",
  createdAt: "2026-11-09T10:00:00.000Z",
  updatedAt: "2026-11-09T10:00:00.000Z",
  budget: 150,
  totalPrice: 178,
  servings: 2,
  portionScale: 1.3,
  branchId: "vasylkivska",
  catalog: { provider: "mock", isDemoData: true },
  dishTitles: ["Куряче філе з гречкою та овочами"],
};
