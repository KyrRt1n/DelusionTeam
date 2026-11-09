import { MealPlanStatus, NutritionSource, Prisma, Unit, type PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import type { StoredMealPlan } from "../../domain/planning/types.js";
import { PrismaMealPlanRepository } from "./PrismaMealPlanRepository.js";

const ids = {
  user: "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d",
  plan: "b6a1e2c4-2f1a-4c3e-9a8b-1d2e3f4a5b6c",
  meal: "11111111-1111-4111-8111-111111111111",
  chicken: "22222222-2222-4222-8222-222222222222",
  herbs: "33333333-3333-4333-8333-333333333333",
};
const checkedAt = "2026-11-09T10:00:00.000Z";

const plan: StoredMealPlan = {
  id: ids.plan,
  userId: ids.user,
  status: "over_budget",
  budget: 100,
  servings: 2,
  goal: "maintain",
  totalPrice: 89,
  createdAt: new Date("2026-11-09T10:00:01.000Z"),
  dishes: [
    {
      dishId: ids.meal,
      title: "Курка",
      mealSlot: "dinner",
      requiredAppliances: ["stove"],
      minutes: 20,
      ingredients: [
        { ingredientId: ids.chicken, canonicalName: "куряче філе", amount: 400, unit: "g", optional: false },
        { ingredientId: ids.herbs, canonicalName: "зелень", amount: 20, unit: "g", optional: true },
      ],
      steps: [{ order: 1, instruction: "Смажте" }],
      containsAllergens: [],
    },
  ],
  lines: [
    {
      dishId: ids.meal,
      ingredientId: ids.chicken,
      quantity: 1,
      replacementOf: "mock-chicken-fillet-500",
      product: { providerProductId: "mock-chicken-thigh-450", name: "Стегно", packageSize: 450, packageUnit: "g", price: 89, checkedAt },
    },
    { dishId: ids.meal, ingredientId: ids.herbs, quantity: 0, replacementOf: null, product: null },
  ],
};

describe("PrismaMealPlanRepository", () => {
  it("saves the plan in one nested create without inventing nutrition", async () => {
    const create = vi.fn().mockResolvedValue({});
    await new PrismaMealPlanRepository({ mealPlan: { create } } as unknown as Pick<PrismaClient, "mealPlan">).save(plan);

    const data = create.mock.calls[0]?.[0].data;
    expect(data).toMatchObject({ id: ids.plan, userId: ids.user, status: MealPlanStatus.OVER_BUDGET, totalPrice: 89 });
    const meal = data.meals.create[0];
    expect(meal.instructions).toMatchObject({
      position: 0,
      mealSlot: "dinner",
      ingredientOrder: [ids.chicken, ids.herbs],
      replacements: { [ids.chicken]: "mock-chicken-fillet-500" },
    });
    const [chicken, herbs] = meal.ingredients.create;
    expect(chicken.unit).toBe(Unit.G);
    expect(chicken.productMatch.create).toMatchObject({ quantity: 1, nutritionSource: NutritionSource.UNKNOWN, packageUnit: Unit.G });
    expect(herbs.productMatch).toBeUndefined();
  });

  it("reads a plan back, restoring order, products and the replacement marker", async () => {
    const row = {
      id: ids.plan,
      userId: ids.user,
      status: MealPlanStatus.OVER_BUDGET,
      budget: new Prisma.Decimal("100.00"),
      servings: 2,
      goal: "maintain",
      totalPrice: new Prisma.Decimal("89.00"),
      createdAt: plan.createdAt,
      meals: [
        {
          id: ids.meal,
          mealPlanId: ids.plan,
          title: "Курка",
          minutes: 20,
          kcalEstimate: null,
          proteinEstimate: null,
          instructions: {
            position: 0,
            mealSlot: "dinner",
            requiredAppliances: ["stove"],
            containsAllergens: [],
            steps: [{ order: 1, instruction: "Смажте" }],
            ingredientOrder: [ids.chicken, ids.herbs],
            replacements: { [ids.chicken]: "mock-chicken-fillet-500" },
          },
          // rows arrive in arbitrary order; ingredientOrder must win
          ingredients: [
            { id: ids.herbs, mealId: ids.meal, canonicalName: "зелень", amount: new Prisma.Decimal("20"), unit: Unit.G, optional: true, productMatch: null },
            {
              id: ids.chicken,
              mealId: ids.meal,
              canonicalName: "куряче філе",
              amount: new Prisma.Decimal("400"),
              unit: Unit.G,
              optional: false,
              productMatch: {
                id: "44444444-4444-4444-8444-444444444444",
                ingredientId: ids.chicken,
                providerProductId: "mock-chicken-thigh-450",
                name: "Стегно",
                packageSize: new Prisma.Decimal("450"),
                packageUnit: Unit.G,
                quantity: 1,
                price: new Prisma.Decimal("89.00"),
                nutritionJson: null,
                nutritionSource: NutritionSource.UNKNOWN,
                checkedAt: new Date(checkedAt),
              },
            },
          ],
        },
      ],
    };
    const findFirst = vi.fn().mockResolvedValue(row);
    const restored = await new PrismaMealPlanRepository({ mealPlan: { findFirst } } as unknown as Pick<PrismaClient, "mealPlan">).findById(ids.user, ids.plan);

    expect(findFirst.mock.calls[0]?.[0].where).toEqual({ id: ids.plan, userId: ids.user });
    expect(restored).toEqual(plan);
  });

  it("returns null when the plan is missing or owned by someone else", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const repository = new PrismaMealPlanRepository({ mealPlan: { findFirst } } as unknown as Pick<PrismaClient, "mealPlan">);
    expect(await repository.findById(ids.user, ids.plan)).toBeNull();
  });
});
