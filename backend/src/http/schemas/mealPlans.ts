// Zod schemas of the /api/meal-plans boundary. The response is a simplified MealPlanResult
// (docs/API_CONTRACTS.md §5.1): no dailyNutritionTarget, plus an aggregated `shoppingList` with whole
// packages and leftovers (US-6.1, US-6.2, US-6.4), honest nutrition with its source (US-5.4),
// allergen risk per ingredient (US-5.5), portion scale (US-5.8) and the catalog marker (demo data).

import { z } from "zod";
import { assessAllergenRisk } from "../../domain/allergens/allergenCheck.js";
import { BasketService } from "../../domain/basket/BasketService.js";
import { ingredientNutrition, NutritionCalculator, type NutritionTotals } from "../../domain/nutrition/NutritionCalculator.js";
import { canResize } from "../../domain/nutrition/PortionEstimator.js";
import type { MealPlanSummary, PlanProductCard } from "../../domain/planning/MealPlanService.js";
import { GENERATION_FAILURES, type StoredMealPlan } from "../../domain/planning/types.js";
import { ALLERGEN_VALUES, APPLIANCE_VALUES, type Allergen } from "../../domain/profile/types.js";

const UnitSchema = z.enum(["g", "kg", "ml", "l", "pcs"]);

export const CreateMealPlanBodySchema = z.object({ branchId: z.string().min(1).max(64) }).strict();
export const RecalculateBodySchema = z.object({ ingredientId: z.string().uuid(), action: z.literal("replace") }).strict();
export const ResizeBodySchema = z.object({ direction: z.enum(["smaller", "larger"]) }).strict();
// Safe-Write: the only way to start a cart write; `confirmed` has no default anywhere (docs/API_CONTRACTS.md).
export const ConfirmCartRequestSchema = z.object({ confirmed: z.literal(true) }).strict();
export const CartResultSchema = z.object({
  cartId: z.string().min(1),
  items: z.array(z.object({
    providerProductId: z.string().min(1),
    quantity: z.number().int().positive(),
    priceAtConfirmation: z.number().nonnegative(),
  }).strict()),
  totalPrice: z.number().nonnegative(),
  warnings: z.array(z.string()),
  confirmedAt: z.string().datetime(),
}).strict();
export const ReplaceDishBodySchema = z.object({ recipeId: z.string().min(1).max(200) }).strict();
export const DishIdParamSchema = z.string().uuid();

/** US-5.1: alternatives for one dish of a saved plan, validated before they leave the server. */
export const DishAlternativesSchema = z.object({
  alternatives: z.array(z.object({
    recipeId: z.string().min(1),
    title: z.string().min(1),
    mealSlot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    minutes: z.number().int().positive(),
    requiredAppliances: z.array(z.string()),
    estimatedCost: z.number().nonnegative(),
    attribution: z.object({ name: z.string(), url: z.string().url() }).nullable(),
  }).strict()).max(3),
}).strict();
export const ListMealPlansQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(50).optional() }).strict();

const NutritionSourceSchema = z.enum(["product", "reference_estimate", "unknown"]);
const NutritionInfoSchema = z.object({
  kcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
});
const NutritionTotalsSchema = z.object({
  perServing: NutritionInfoSchema.nullable(),
  total: NutritionInfoSchema.nullable(),
  isComplete: z.boolean(),
  source: NutritionSourceSchema,
  unknownIngredientIds: z.array(z.string().min(1)),
});
const AllergenRiskSchema = z.object({
  status: z.enum(["none_detected", "warning"]),
  relevantAllergens: z.array(z.enum(ALLERGEN_VALUES)),
  warningReasons: z.array(z.enum(["product_not_matched", "composition_missing", "possible_trace", "composition_unrecognized"])),
});

const DishSchema = z.object({
  dishId: z.string().min(1),
  source: z.enum(["template", "codex"]),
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
  nutrition: NutritionTotalsSchema,
  /** original recipe the dish is based on (ADR 0010); null for Cooksi's own recipes */
  attribution: z.object({ name: z.string().min(1), url: z.string().url().startsWith("https://") }).nullable(),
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
  imageUrl: z.string().url().startsWith("https://").nullable(),
});

const CatalogSchema = z.object({ provider: z.enum(["mock", "silpo"]), isDemoData: z.boolean() });
const GenerationSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("completed"), attempts: z.number().int().min(1).max(2) }),
  z.object({ status: z.literal("fallback"), attempts: z.number().int().min(1).max(2), reason: z.enum(GENERATION_FAILURES) }),
]);

export const MealPlanResultSchema = z.object({
  mealPlanId: z.string().uuid(),
  status: z.enum(["ready", "over_budget"]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  branchId: z.string().min(1).nullable(),
  catalog: CatalogSchema,
  servings: z.number().int().positive(),
  portion: z.object({ scale: z.number().positive(), canMakeSmaller: z.boolean(), canMakeLarger: z.boolean() }),
  allergens: z.array(z.enum(ALLERGEN_VALUES)),
  nutrition: NutritionTotalsSchema,
  dishes: z.array(DishSchema),
  generation: GenerationSchema.optional(),
  matchedIngredients: z.array(
    z.object({
      dishId: z.string().min(1),
      ingredientId: z.string().min(1),
      match: ProductMatchSchema.nullable(),
      replacementOf: z.string().nullable(),
      nutrition: z.object({ source: NutritionSourceSchema, perServing: NutritionInfoSchema.nullable() }),
      allergenRisk: AllergenRiskSchema,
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

export const MealPlanListItemSchema = z.object({
  mealPlanId: z.string().uuid(),
  status: z.enum(["ready", "over_budget"]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  budget: z.number().positive(),
  totalPrice: z.number().nonnegative(),
  servings: z.number().int().positive(),
  portionScale: z.number().positive(),
  branchId: z.string().min(1).nullable(),
  catalog: CatalogSchema,
  dishTitles: z.array(z.string().min(1)),
});
export const MealPlanListSchema = z.array(MealPlanListItemSchema);
export type MealPlanListItem = z.infer<typeof MealPlanListItemSchema>;

export const ProductIdParamSchema = z.string().min(1).max(256);

/** Product card of a plan product: current store data at the plan's branch (photo, price, stock). */
export const ProductCardSchema = z.object({
  providerProductId: z.string().min(1),
  name: z.string().min(1),
  imageUrl: z.string().url().startsWith("https://").nullable(),
  productUrl: z.string().url().startsWith("https://").nullable(),
  packageSize: z.number().positive(),
  packageUnit: UnitSchema,
  price: z.number().nonnegative(),
  oldPrice: z.number().nonnegative().nullable(),
  inStock: z.boolean(),
  stock: z.object({ amount: z.number().nonnegative(), unit: z.enum(["pcs", "kg"]) }).nullable(),
  nutritionPer100g: NutritionInfoSchema.nullable(),
  composition: z.string().nullable(),
  branch: z.object({ branchId: z.string().min(1), displayName: z.string().min(1).nullable() }),
  catalog: CatalogSchema,
  checkedAt: z.string().datetime(),
});
export type ProductCard = z.infer<typeof ProductCardSchema>;

export function toProductCard(card: PlanProductCard): ProductCard {
  const { details } = card;
  return ProductCardSchema.parse({
    providerProductId: details.providerProductId,
    name: details.name,
    imageUrl: details.imageUrl,
    productUrl: details.productUrl,
    packageSize: details.packageSize,
    packageUnit: details.packageUnit,
    price: details.price,
    oldPrice: details.oldPrice,
    inStock: details.inStock,
    stock: details.stock,
    nutritionPer100g: details.nutritionPer100g,
    composition: details.composition,
    branch: { branchId: card.branchId, displayName: card.branchName },
    catalog: catalogOf(card.plan.catalogProvider),
    checkedAt: details.checkedAt,
  });
}

const catalogOf = (provider: StoredMealPlan["catalogProvider"]) => ({ provider, isDemoData: provider === "mock" });

export function toMealPlanListItem(summary: MealPlanSummary): MealPlanListItem {
  return MealPlanListItemSchema.parse({
    mealPlanId: summary.id,
    status: summary.status,
    createdAt: summary.createdAt.toISOString(),
    updatedAt: summary.updatedAt.toISOString(),
    budget: summary.budget,
    totalPrice: summary.totalPrice,
    servings: summary.servings,
    portionScale: summary.portionScale,
    branchId: summary.branchId,
    catalog: catalogOf(summary.catalogProvider),
    dishTitles: summary.dishTitles,
  });
}

const totals = (value: NutritionTotals) => ({ ...value, unknownIngredientIds: [...value.unknownIngredientIds] });

/** Rebuilds the shopping list, totals, nutrition and allergen risk from stored lines, so GET always agrees with POST. */
export function toMealPlanResult(plan: StoredMealPlan, currentAllergens: readonly Allergen[] = []): MealPlanResult {
  const allergens = [...new Set([...plan.allergens, ...currentAllergens])];
  const attempts = plan.generationAttempts ?? [];
  const lastAttempt = attempts.at(-1);
  const list = BasketService.buildShoppingList(plan.dishes, plan.lines, plan.budget);
  const ingredients = new Map(plan.dishes.flatMap((dish) => dish.ingredients.map((ingredient) => [ingredient.ingredientId, ingredient] as const)));
  return MealPlanResultSchema.parse({
    mealPlanId: plan.id,
    status: plan.status,
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
    branchId: plan.branchId,
    catalog: catalogOf(plan.catalogProvider),
    servings: plan.servings,
    portion: {
      scale: plan.portionScale,
      canMakeSmaller: canResize(plan.portionScale, "smaller"),
      canMakeLarger: canResize(plan.portionScale, "larger"),
    },
    allergens,
    nutrition: totals(NutritionCalculator.forPlan(plan.dishes, plan.lines, plan.servings)),
    ...(lastAttempt ? { generation: lastAttempt.outcome === "accepted"
      ? { status: "completed", attempts: attempts.length }
      : { status: "fallback", attempts: attempts.length, reason: lastAttempt.outcome }
    } : {}),
    dishes: plan.dishes.map((dish) => ({
      dishId: dish.dishId,
      source: dish.source ?? "template",
      title: dish.title,
      mealSlot: dish.mealSlot,
      requiredAppliances: dish.requiredAppliances,
      minutes: dish.minutes,
      ingredients: dish.ingredients.map(({ ingredientId, canonicalName, amount, unit, optional }) => ({ ingredientId, canonicalName, amount, unit, optional })),
      steps: dish.steps,
      containsAllergens: dish.containsAllergens,
      attribution: dish.attribution ?? null,
      nutrition: totals(NutritionCalculator.forDish(dish, plan.lines, plan.servings)),
    })),
    matchedIngredients: plan.lines.map((line) => {
      const ingredient = ingredients.get(line.ingredientId);
      return {
        dishId: line.dishId,
        ingredientId: line.ingredientId,
        match: line.product
          ? {
              ingredientId: line.ingredientId,
              providerProductId: line.product.providerProductId,
              name: line.product.name,
              packageSize: line.product.packageSize,
              packageUnit: line.product.packageUnit,
              price: line.product.price,
              checkedAt: line.product.checkedAt,
              quantity: line.quantity,
              inStock: true,
            }
          : null,
        replacementOf: line.replacementOf,
        nutrition: ingredient ? ingredientNutrition(ingredient, line, plan.servings) : { source: "unknown", perServing: null },
        allergenRisk: assessAllergenRisk(allergens, line.product),
      };
    }),
    shoppingList: { items: list.items, missingIngredientIds: list.missingIngredientIds, isComplete: list.isComplete },
    summary: list.summary,
  });
}
