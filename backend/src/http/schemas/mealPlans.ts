// Zod schemas of the /api/meal-plans boundary. The response is a simplified MealPlanResult
// (docs/API_CONTRACTS.md): no dailyNutritionTarget, nutrition or allergenRisk in this version,
// plus an aggregated `shoppingList` with whole packages and leftovers (US-6.1, US-6.2, US-6.4).

import { z } from "zod";
import { BasketService } from "../../domain/basket/BasketService.js";
import type { StoredMealPlan } from "../../domain/planning/types.js";
import { ALLERGEN_VALUES, APPLIANCE_VALUES } from "../../domain/profile/types.js";

const UnitSchema = z.enum(["g", "kg", "ml", "l", "pcs"]);

export const CreateMealPlanBodySchema = z.object({ branchId: z.string().min(1).max(64) }).strict();

const DishSchema = z.object({
  dishId: z.string().min(1),
  title: z.string().min(1),
  mealSlot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  requiredAppliances: z.array(z.enum(APPLIANCE_VALUES)),
  minutes: z.number().int().positive(),
  ingredients: z.array(
    z.object({
      ingredientId: z.string().min(1),
      canonicalName: z.string().min(1),
      amount: z.number().positive(),
      unit: UnitSchema,
      optional: z.boolean(),
    }),
  ),
  steps: z.array(z.object({ order: z.number().int().positive(), instruction: z.string().min(1) })),
  containsAllergens: z.array(z.enum(ALLERGEN_VALUES)),
});

const ProductMatchSchema = z.object({
  ingredientId: z.string().min(1),
  providerProductId: z.string().min(1),
  name: z.string().min(1),
  packageSize: z.number().positive(),
  packageUnit: UnitSchema,
  quantity: z.number().int().positive(),
  price: z.number().nonnegative(),
  inStock: z.literal(true),
  checkedAt: z.string().datetime(),
});

const ShoppingItemSchema = z.object({
  providerProductId: z.string().min(1),
  name: z.string().min(1),
  packageSize: z.number().positive(),
  packageUnit: UnitSchema,
  quantity: z.number().int().positive(),
  price: z.number().nonnegative(),
  lineTotal: z.number().nonnegative(),
  baseUnit: z.enum(["g", "ml", "pcs"]),
  requiredAmount: z.number().nonnegative(),
  purchasedAmount: z.number().nonnegative(),
  leftoverAmount: z.number().nonnegative(),
  ingredientIds: z.array(z.string().min(1)),
  replacementOf: z.string().nullable(),
});

export const MealPlanResultSchema = z.object({
  mealPlanId: z.string().uuid(),
  status: z.enum(["ready", "over_budget"]),
  createdAt: z.string().datetime(),
  servings: z.number().int().positive(),
  dishes: z.array(DishSchema),
  matchedIngredients: z.array(
    z.object({
      dishId: z.string().min(1),
      ingredientId: z.string().min(1),
      match: ProductMatchSchema.nullable(),
      replacementOf: z.string().nullable(),
    }),
  ),
  shoppingList: z.object({
    items: z.array(ShoppingItemSchema),
    missingIngredientIds: z.array(z.string().min(1)),
    isComplete: z.boolean(),
  }),
  summary: z.object({
    totalPrice: z.number().nonnegative(),
    budget: z.number().positive(),
    isOverBudget: z.boolean(),
    overBudgetBy: z.number().nonnegative(),
  }),
});
export type MealPlanResult = z.infer<typeof MealPlanResultSchema>;

/** Rebuilds the shopping list and totals from stored lines, so GET always agrees with POST. */
export function toMealPlanResult(plan: StoredMealPlan): MealPlanResult {
  const list = BasketService.buildShoppingList(plan.dishes, plan.lines, plan.budget);
  return MealPlanResultSchema.parse({
    mealPlanId: plan.id,
    status: plan.status,
    createdAt: plan.createdAt.toISOString(),
    servings: plan.servings,
    dishes: plan.dishes,
    matchedIngredients: plan.lines.map((line) => ({
      dishId: line.dishId,
      ingredientId: line.ingredientId,
      match: line.product ? { ingredientId: line.ingredientId, ...line.product, quantity: line.quantity, inStock: true } : null,
      replacementOf: line.replacementOf,
    })),
    shoppingList: { items: list.items, missingIngredientIds: list.missingIngredientIds, isComplete: list.isComplete },
    summary: list.summary,
  });
}
