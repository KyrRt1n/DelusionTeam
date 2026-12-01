// PrismaMealPlanRepository — persists a plan into the MealPlan/Meal/Ingredient/ProductMatch tables.
// Fields without a column — meal slot, appliances, allergens, steps, order and the "replaced from"
// marker, product photos — live in Meal.instructions (JSON) and are validated with Zod on read. Nutrition per 100 g is
// stored in ProductMatch.nutritionJson (validated on read; source "unknown" when absent).

import {
  MealPlanStatus as DbStatus,
  NutritionSource,
  Unit as DbUnit,
  type AiRun,
  type Ingredient,
  type Meal,
  type MealPlan,
  type PrismaClient,
  type ProductMatch,
} from "@prisma/client";
import { z } from "zod";
import type { MealPlanRepository, MealPlanSummary, UpdateResult } from "../../domain/planning/MealPlanService.js";
import { recipeIdentity } from "../../domain/planning/recipeIdentity.js";
import { GENERATION_FAILURES, type CatalogProvider, type MatchedLine, type MealPlanStatus, type PlannedDish, type StoredMealPlan } from "../../domain/planning/types.js";
import { ALLERGEN_VALUES, APPLIANCE_VALUES, type Allergen } from "../../domain/profile/types.js";

const UNITS = ["g", "kg", "ml", "l", "pcs"] as const;

const InstructionsObjectSchema = z.object({
  position: z.number().int().nonnegative(),
  source: z.enum(["template", "codex"]).optional(),
  mealSlot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  requiredAppliances: z.array(z.enum(APPLIANCE_VALUES)),
  containsAllergens: z.array(z.enum(ALLERGEN_VALUES)),
  steps: z.array(z.object({ order: z.number().int().positive(), instruction: z.string() })),
  ingredientOrder: z.array(z.string()),
  /** ingredientId -> providerProductId of the product it replaced */
  replacements: z.record(z.string()),
  /** ingredientId -> https photo of its product; absent in plans saved before photos were stored */
  images: z.record(z.string().url().startsWith("https://")).optional().default({}),
  /** link to the original recipe (ADR 0010); absent in plans saved before it was stored */
  attribution: z
    .object({ name: z.string().min(1), url: z.string().url().startsWith("https://") })
    .nullable()
    .optional()
    .default(null),
});

/**
 * Plans saved before the original-recipe link was renamed (ADR-0010) keep it as `source: { name, url }`;
 * `source` now means "template" | "codex". Read the old shape as `attribution` so those plans stay readable.
 */
function upgradeLegacyInstructions(raw: unknown): unknown {
  if (raw === null || typeof raw !== "object") return raw;
  const { source, ...rest } = raw as Record<string, unknown>;
  if (source === null || typeof source !== "object") return raw;
  return { ...rest, attribution: rest["attribution"] ?? source };
}

const InstructionsSchema = z.preprocess(upgradeLegacyInstructions, InstructionsObjectSchema);

const NutritionSchema = z.object({
  kcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
});

const isAllergen = (value: string): value is Allergen => (ALLERGEN_VALUES as readonly string[]).includes(value);
const toProvider = (value: string): CatalogProvider => (value === "silpo" ? "silpo" : "mock");

const GenerationOutcomeSchema = z.enum(["accepted", ...GENERATION_FAILURES]);
type Row = MealPlan & {
  aiRuns: AiRun[];
  meals: Array<Meal & { ingredients: Array<Ingredient & { productMatch: ProductMatch | null }> }>;
};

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
      ...(instructions.source ? { source: instructions.source } : {}),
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
        ...(ingredient.baseAmount ? { baseAmount: ingredient.baseAmount.toNumber() } : {}),
      })),
      steps: instructions.steps,
      containsAllergens: instructions.containsAllergens,
      attribution: instructions.attribution,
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
              nutritionPer100g:
                match.nutritionSource === NutritionSource.PRODUCT ? (NutritionSchema.safeParse(match.nutritionJson).data ?? null) : null,
              composition: match.composition,
              imageUrl: instructions.images[ingredient.id] ?? null,
            }
          : null,
        quantity: match?.quantity ?? 0,
        replacementOf: instructions.replacements[ingredient.id] ?? null,
      });
    }
  }

  const generationAttempts = row.aiRuns.flatMap((run) => {
    const outcome = GenerationOutcomeSchema.safeParse(run.outcome);
    return outcome.success ? [{ outcome: outcome.data, modelId: run.model, promptVersion: run.promptVersion, latencyMs: run.latencyMs }] : [];
  });
  return {
    id: row.id,
    userId: row.userId,
    status: toStatus(row.status),
    branchId: row.branchId,
    catalogProvider: toProvider(row.catalogProvider),
    portionScale: row.portionScale.toNumber(),
    allergens: row.allergens.filter(isAllergen),
    exclusions: row.exclusions,
    budget: row.budget.toNumber(),
    servings: row.servings,
    goal: row.goal,
    totalPrice: row.totalPrice?.toNumber() ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    dishes,
    lines,
    ...(generationAttempts.length > 0 ? { generationAttempts } : {}),
  };
}

const INCLUDE = {
  meals: { include: { ingredients: { include: { productMatch: true } } } },
  aiRuns: { orderBy: { createdAt: "asc" } },
} as const;

/** Nested create of the plan's meals, ingredients and product matches. */
function mealsData(plan: StoredMealPlan) {
  const lineByIngredient = new Map(plan.lines.map((line) => [line.ingredientId, line]));
  return plan.dishes.map((dish, position) => {
    const replacements: Record<string, string> = {};
    const images: Record<string, string> = {};
    for (const ingredient of dish.ingredients) {
      const line = lineByIngredient.get(ingredient.ingredientId);
      if (line?.replacementOf) replacements[ingredient.ingredientId] = line.replacementOf;
      if (line?.product?.imageUrl) images[ingredient.ingredientId] = line.product.imageUrl;
    }
    return {
      id: dish.dishId,
      title: dish.title,
      minutes: dish.minutes,
      instructions: {
        position,
        ...(dish.source ? { source: dish.source } : {}),
        mealSlot: dish.mealSlot,
        requiredAppliances: dish.requiredAppliances,
        containsAllergens: dish.containsAllergens,
        steps: dish.steps,
        ingredientOrder: dish.ingredients.map((ingredient) => ingredient.ingredientId),
        replacements,
        images,
        ...(dish.attribution ? { attribution: { name: dish.attribution.name, url: dish.attribution.url } } : {}),
      },
      ingredients: {
        create: dish.ingredients.map((ingredient) => {
          const line = lineByIngredient.get(ingredient.ingredientId);
          const match = line?.product;
          return {
            id: ingredient.ingredientId,
            canonicalName: ingredient.canonicalName,
            amount: ingredient.amount,
            baseAmount: ingredient.baseAmount ?? null,
            unit: toDbUnit(ingredient.unit),
            optional: ingredient.optional,
            ...(match && line
              ? {
                  productMatch: {
                    create: {
                      providerProductId: match.providerProductId,
                      name: match.name,
                      packageSize: match.packageSize,
                      packageUnit: toDbUnit(match.packageUnit),
                      quantity: line.quantity,
                      price: match.price,
                      // No nutrition data is invented: without product data the source is "unknown".
                      ...(match.nutritionPer100g ? { nutritionJson: { ...match.nutritionPer100g } } : {}),
                      nutritionSource: match.nutritionPer100g ? NutritionSource.PRODUCT : NutritionSource.UNKNOWN,
                      composition: match.composition ?? null,
                      checkedAt: new Date(match.checkedAt),
                    },
                  },
                }
              : {}),
          };
        }),
      },
    };
  });
}

function scalars(plan: StoredMealPlan) {
  return {
    status: plan.status === "ready" ? DbStatus.READY : DbStatus.OVER_BUDGET,
    budget: plan.budget,
    servings: plan.servings,
    goal: plan.goal,
    totalPrice: plan.totalPrice,
    branchId: plan.branchId,
    catalogProvider: plan.catalogProvider,
    portionScale: plan.portionScale,
    allergens: plan.allergens,
    exclusions: plan.exclusions,
  };
}

export class PrismaMealPlanRepository implements MealPlanRepository {
  constructor(private readonly client: Pick<PrismaClient, "mealPlan" | "$transaction">) {}

  async recipeHistory(userId: string) {
    const plans = await this.client.mealPlan.findMany({
      where: { userId },
      select: { meals: { select: { instructions: true, ingredients: { select: { canonicalName: true } } } } },
    });
    return plans.flatMap(({ meals }) => meals.map(({ instructions, ingredients }) => {
      const { requiredAppliances, steps } = InstructionsSchema.parse(instructions);
      return recipeIdentity({ ingredients, requiredAppliances }, steps.map(({ instruction }) => instruction));
    }));
  }

  async save(plan: StoredMealPlan): Promise<void> {
    const attempts = plan.generationAttempts ?? [];
    // A single nested create is one transaction: a plan is stored completely or not at all.
    await this.client.mealPlan.create({
      data: {
        id: plan.id,
        userId: plan.userId,
        ...scalars(plan),
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
        meals: { create: mealsData(plan) },
        ...(attempts.length ? {
          aiRuns: {
            create: attempts.map((run, index) => ({
              model: run.modelId, promptVersion: run.promptVersion, latencyMs: run.latencyMs, outcome: run.outcome,
              // Nested writes can share a timestamp. Preserve the attempt order on reload.
              createdAt: new Date(plan.createdAt.getTime() - attempts.length + index + 1),
              ...(run.outcome !== "accepted" ? { validationErrors: [run.outcome] } : {}),
            })),
          },
        } : {}),
      },
    });
  }

  async update(plan: StoredMealPlan, expectedUpdatedAt: Date): Promise<UpdateResult> {
    // Ownership and the expected version are part of the WHERE, and the old meals are removed in the same
    // transaction as the new ones are created: a failed or concurrent update leaves the previous plan intact.
    return this.client.$transaction(async (tx) => {
      const claimed = await tx.mealPlan.updateMany({
        where: { id: plan.id, userId: plan.userId, updatedAt: expectedUpdatedAt },
        data: { ...scalars(plan), updatedAt: plan.updatedAt },
      });
      if (claimed.count === 0) {
        const exists = await tx.mealPlan.findFirst({ where: { id: plan.id, userId: plan.userId }, select: { id: true } });
        return exists ? "conflict" : "missing";
      }
      await tx.mealPlan.update({ where: { id: plan.id }, data: { meals: { deleteMany: {}, create: mealsData(plan) } } });
      return "updated";
    });
  }

  async delete(userId: string, id: string): Promise<boolean> {
    // Ownership is part of the WHERE; meals, ingredients and product matches go with the plan (onDelete: Cascade).
    const { count } = await this.client.mealPlan.deleteMany({ where: { id, userId } });
    return count > 0;
  }

  async findById(userId: string, id: string): Promise<StoredMealPlan | null> {
    const row = await this.client.mealPlan.findFirst({ where: { id, userId }, include: INCLUDE });
    return row ? toPlan(row) : null;
  }

  async list(userId: string, limit: number): Promise<MealPlanSummary[]> {
    const rows = await this.client.mealPlan.findMany({
      where: { userId, status: { in: [DbStatus.READY, DbStatus.OVER_BUDGET] } },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        budget: true,
        totalPrice: true,
        servings: true,
        portionScale: true,
        branchId: true,
        catalogProvider: true,
        meals: { select: { title: true, instructions: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      status: toStatus(row.status),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      budget: row.budget.toNumber(),
      totalPrice: row.totalPrice?.toNumber() ?? 0,
      servings: row.servings,
      portionScale: row.portionScale.toNumber(),
      branchId: row.branchId,
      catalogProvider: toProvider(row.catalogProvider),
      dishTitles: row.meals
        .map((meal) => ({ title: meal.title, position: InstructionsObjectSchema.shape.position.safeParse((meal.instructions as { position?: unknown } | null)?.position).data ?? 0 }))
        .sort((left, right) => left.position - right.position)
        .map((meal) => meal.title),
    }));
  }
}
