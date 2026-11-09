// PrismaMealPlanRepository — persists a plan into the existing MealPlan/Meal/Ingredient/ProductMatch tables
// (no schema change). Fields without a column — meal slot, appliances, allergens, steps, order and the
// "replaced from" marker — live in Meal.instructions (JSON) and are validated with Zod on read.

import {
  MealPlanStatus as DbStatus,
  NutritionSource,
  Unit as DbUnit,
  type Ingredient,
  type Meal,
  type MealPlan,
  type PrismaClient,
  type ProductMatch,
} from "@prisma/client";
import { z } from "zod";
import type { MealPlanRepository } from "../../domain/planning/MealPlanService.js";
import type { MatchedLine, MealPlanStatus, PlannedDish, StoredMealPlan } from "../../domain/planning/types.js";
import { ALLERGEN_VALUES, APPLIANCE_VALUES } from "../../domain/profile/types.js";

const UNITS = ["g", "kg", "ml", "l", "pcs"] as const;

const InstructionsSchema = z.object({
  position: z.number().int().nonnegative(),
  mealSlot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  requiredAppliances: z.array(z.enum(APPLIANCE_VALUES)),
  containsAllergens: z.array(z.enum(ALLERGEN_VALUES)),
  steps: z.array(z.object({ order: z.number().int().positive(), instruction: z.string() })),
  ingredientOrder: z.array(z.string()),
  /** ingredientId -> providerProductId of the product it replaced */
  replacements: z.record(z.string()),
});

type Row = MealPlan & { meals: Array<Meal & { ingredients: Array<Ingredient & { productMatch: ProductMatch | null }> }> };

const toDbUnit = (unit: (typeof UNITS)[number]): DbUnit => DbUnit[unit.toUpperCase() as keyof typeof DbUnit];
const fromDbUnit = (unit: DbUnit): (typeof UNITS)[number] => unit.toLowerCase() as (typeof UNITS)[number];

function toStatus(status: DbStatus): MealPlanStatus {
  if (status === DbStatus.READY) return "ready";
  if (status === DbStatus.OVER_BUDGET) return "over_budget";
  throw new Error(`Unsupported meal plan status: ${status}`);
}

function toPlan(row: Row): StoredMealPlan {
  const dishes: PlannedDish[] = [];
  const lines: MatchedLine[] = [];
  const parsed = row.meals
    .map((meal) => ({ meal, instructions: InstructionsSchema.parse(meal.instructions) }))
    .sort((left, right) => left.instructions.position - right.instructions.position);

  for (const { meal, instructions } of parsed) {
    const byId = new Map(meal.ingredients.map((ingredient) => [ingredient.id, ingredient]));
    const ordered = instructions.ingredientOrder.flatMap((id) => {
      const ingredient = byId.get(id);
      return ingredient ? [ingredient] : [];
    });
    dishes.push({
      dishId: meal.id,
      title: meal.title,
      mealSlot: instructions.mealSlot,
      requiredAppliances: instructions.requiredAppliances,
      minutes: meal.minutes,
      ingredients: ordered.map((ingredient) => ({
        ingredientId: ingredient.id,
        canonicalName: ingredient.canonicalName,
        amount: ingredient.amount.toNumber(),
        unit: fromDbUnit(ingredient.unit),
        optional: ingredient.optional,
      })),
      steps: instructions.steps,
      containsAllergens: instructions.containsAllergens,
    });
    for (const ingredient of ordered) {
      const match = ingredient.productMatch;
      lines.push({
        dishId: meal.id,
        ingredientId: ingredient.id,
        product: match
          ? {
              providerProductId: match.providerProductId,
              name: match.name,
              packageSize: match.packageSize.toNumber(),
              packageUnit: fromDbUnit(match.packageUnit),
              price: match.price.toNumber(),
              checkedAt: match.checkedAt.toISOString(),
            }
          : null,
        quantity: match?.quantity ?? 0,
        replacementOf: instructions.replacements[ingredient.id] ?? null,
      });
    }
  }

  return {
    id: row.id,
    userId: row.userId,
    status: toStatus(row.status),
    budget: row.budget.toNumber(),
    servings: row.servings,
    goal: row.goal,
    totalPrice: row.totalPrice?.toNumber() ?? 0,
    createdAt: row.createdAt,
    dishes,
    lines,
  };
}

export class PrismaMealPlanRepository implements MealPlanRepository {
  constructor(private readonly client: Pick<PrismaClient, "mealPlan">) {}

  async save(plan: StoredMealPlan): Promise<void> {
    const lineByIngredient = new Map(plan.lines.map((line) => [line.ingredientId, line]));
    // A single nested create is one transaction: a plan is stored completely or not at all.
    await this.client.mealPlan.create({
      data: {
        id: plan.id,
        userId: plan.userId,
        status: plan.status === "ready" ? DbStatus.READY : DbStatus.OVER_BUDGET,
        budget: plan.budget,
        servings: plan.servings,
        goal: plan.goal,
        totalPrice: plan.totalPrice,
        createdAt: plan.createdAt,
        meals: {
          create: plan.dishes.map((dish, position) => {
            const replacements: Record<string, string> = {};
            for (const ingredient of dish.ingredients) {
              const original = lineByIngredient.get(ingredient.ingredientId)?.replacementOf;
              if (original) replacements[ingredient.ingredientId] = original;
            }
            return {
              id: dish.dishId,
              title: dish.title,
              minutes: dish.minutes,
              instructions: {
                position,
                mealSlot: dish.mealSlot,
                requiredAppliances: dish.requiredAppliances,
                containsAllergens: dish.containsAllergens,
                steps: dish.steps,
                ingredientOrder: dish.ingredients.map((ingredient) => ingredient.ingredientId),
                replacements,
              },
              ingredients: {
                create: dish.ingredients.map((ingredient) => {
                  const product = lineByIngredient.get(ingredient.ingredientId);
                  const match = product?.product;
                  return {
                    id: ingredient.ingredientId,
                    canonicalName: ingredient.canonicalName,
                    amount: ingredient.amount,
                    unit: toDbUnit(ingredient.unit),
                    optional: ingredient.optional,
                    ...(match && product
                      ? {
                          productMatch: {
                            create: {
                              providerProductId: match.providerProductId,
                              name: match.name,
                              packageSize: match.packageSize,
                              packageUnit: toDbUnit(match.packageUnit),
                              quantity: product.quantity,
                              price: match.price,
                              // No nutrition data is invented: the source is explicitly "unknown".
                              nutritionSource: NutritionSource.UNKNOWN,
                              checkedAt: new Date(match.checkedAt),
                            },
                          },
                        }
                      : {}),
                  };
                }),
              },
            };
          }),
        },
      },
    });
  }

  async findById(userId: string, id: string): Promise<StoredMealPlan | null> {
    const row = await this.client.mealPlan.findFirst({
      where: { id, userId },
      include: { meals: { include: { ingredients: { include: { productMatch: true } } } } },
    });
    return row ? toPlan(row) : null;
  }
}
