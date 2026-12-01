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
const attribution = { name: "Євген Клопотенко", url: "https://klopotenko.com/udon-z-kurkoyu-ta-ovochamy-vid-yevgena-klopotenka/" };

const plan: StoredMealPlan = {
  id: ids.plan,
  userId: ids.user,
  status: "over_budget",
  branchId: "vasylkivska",
  catalogProvider: "mock",
  portionScale: 1,
  allergens: ["gluten"],
  exclusions: ["гриби"],
  budget: 100,
  servings: 2,
  goal: "maintain",
  totalPrice: 89,
  createdAt: new Date("2026-11-09T10:00:01.000Z"),
  updatedAt: new Date("2026-11-09T10:00:01.000Z"),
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
      attribution,
    },
  ],
  lines: [
    {
      dishId: ids.meal,
      ingredientId: ids.chicken,
      quantity: 1,
      replacementOf: "mock-chicken-fillet-500",
      product: {
        providerProductId: "mock-chicken-thigh-450",
        name: "Стегно",
        packageSize: 450,
        packageUnit: "g",
        price: 89,
        checkedAt,
        nutritionPer100g: null,
        composition: null,
        imageUrl: "https://images.silpo.ua/v2/products/500x500/webp/thigh.png",
      },
    },
    { dishId: ids.meal, ingredientId: ids.herbs, quantity: 0, replacementOf: null, product: null },
  ],
};

type Client = Pick<PrismaClient, "mealPlan" | "$transaction">;
const client = (mealPlan: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ mealPlan, ...extra }) as unknown as Client;

describe("PrismaMealPlanRepository", () => {
  it("saves the plan in one nested create without inventing nutrition", async () => {
    const create = vi.fn().mockResolvedValue({});
    await new PrismaMealPlanRepository(client({ create })).save(plan);

    const data = create.mock.calls[0]?.[0].data;
    expect(data).toMatchObject({
      id: ids.plan,
      userId: ids.user,
      status: MealPlanStatus.OVER_BUDGET,
      totalPrice: 89,
      branchId: "vasylkivska",
      catalogProvider: "mock",
      portionScale: 1,
      allergens: ["gluten"],
      exclusions: ["гриби"],
    });
    const meal = data.meals.create[0];
    expect(meal.instructions).toMatchObject({
      position: 0,
      mealSlot: "dinner",
      ingredientOrder: [ids.chicken, ids.herbs],
      replacements: { [ids.chicken]: "mock-chicken-fillet-500" },
      images: { [ids.chicken]: "https://images.silpo.ua/v2/products/500x500/webp/thigh.png" },
      attribution,
    });
    const [chicken, herbs] = meal.ingredients.create;
    expect(chicken.unit).toBe(Unit.G);
    expect(chicken.productMatch.create).toMatchObject({ quantity: 1, nutritionSource: NutritionSource.UNKNOWN, packageUnit: Unit.G });
    expect(chicken.productMatch.create).not.toHaveProperty("nutritionJson");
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
      branchId: "vasylkivska",
      catalogProvider: "mock",
      portionScale: new Prisma.Decimal("1.000"),
      allergens: ["gluten", "not-an-allergen"],
      exclusions: ["гриби"],
      createdAt: plan.createdAt,
      updatedAt: plan.updatedAt,
      aiRuns: [],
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
            images: { [ids.chicken]: "https://images.silpo.ua/v2/products/500x500/webp/thigh.png" },
            attribution,
          },
          // rows arrive in arbitrary order; ingredientOrder must win
          ingredients: [
            { id: ids.herbs, mealId: ids.meal, canonicalName: "зелень", amount: new Prisma.Decimal("20"), baseAmount: null, unit: Unit.G, optional: true, productMatch: null },
            {
              id: ids.chicken,
              mealId: ids.meal,
              canonicalName: "куряче філе",
              amount: new Prisma.Decimal("400"),
              baseAmount: null,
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
                composition: null,
                checkedAt: new Date(checkedAt),
              },
            },
          ],
        },
      ],
    };
    const findFirst = vi.fn().mockResolvedValue(row);
    const restored = await new PrismaMealPlanRepository(client({ findFirst })).findById(ids.user, ids.plan);

    expect(findFirst.mock.calls[0]?.[0].where).toEqual({ id: ids.plan, userId: ids.user });
    expect(restored).toEqual(plan);

    // plans saved before recipe attributions were stored have no `attribution` key
    const meal = row.meals[0]!;
    const legacy = { ...row, meals: [{ ...meal, instructions: { ...meal.instructions, attribution: undefined } }] };
    const restoredLegacy = await new PrismaMealPlanRepository(client({ findFirst: vi.fn().mockResolvedValue(legacy) })).findById(ids.user, ids.plan);
    expect(restoredLegacy?.dishes[0]?.attribution).toBeNull();

    // plans saved by the first version of ADR-0010 kept the link as `source: { name, url }`
    const renamed = { ...row, meals: [{ ...meal, instructions: { ...meal.instructions, attribution: undefined, source: attribution } }] };
    const restoredRenamed = await new PrismaMealPlanRepository(client({ findFirst: vi.fn().mockResolvedValue(renamed) })).findById(ids.user, ids.plan);
    expect(restoredRenamed?.dishes[0]?.attribution).toEqual(attribution);
    expect(restoredRenamed?.dishes[0]?.source).toBeUndefined();
  });

  it("returns null when the plan is missing or owned by someone else", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);
    const repository = new PrismaMealPlanRepository(client({ findFirst }));
    expect(await repository.findById(ids.user, ids.plan)).toBeNull();
  });

  it("deletes only the user's own plan and reports whether anything was deleted", async () => {
    const deleteMany = vi.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const repository = new PrismaMealPlanRepository(client({ deleteMany }));
    expect(await repository.delete(ids.user, ids.plan)).toBe(true);
    expect(deleteMany.mock.calls[0]?.[0]).toEqual({ where: { id: ids.plan, userId: ids.user } });
    expect(await repository.delete(ids.user, ids.plan)).toBe(false);
  });

  it("stores product nutrition with source PRODUCT and the composition, and reads them back", async () => {
    const create = vi.fn().mockResolvedValue({});
    const withData: StoredMealPlan = {
      ...plan,
      lines: plan.lines.map((line) =>
        line.product
          ? { ...line, product: { ...line.product, nutritionPer100g: { kcal: 185, proteinG: 18, fatG: 12.5, carbsG: 0 }, composition: "стегно куряче" } }
          : line,
      ),
    };
    await new PrismaMealPlanRepository(client({ create })).save(withData);
    const match = create.mock.calls[0]?.[0].data.meals.create[0].ingredients.create[0].productMatch.create;
    expect(match).toMatchObject({
      nutritionSource: NutritionSource.PRODUCT,
      nutritionJson: { kcal: 185, proteinG: 18, fatG: 12.5, carbsG: 0 },
      composition: "стегно куряче",
    });
  });

  it("updates a plan atomically with an ownership and version check, replacing meals in one transaction", async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const update = vi.fn().mockResolvedValue({});
    const tx = { mealPlan: { updateMany, update, findFirst: vi.fn() } };
    const $transaction = vi.fn(async (run: (inner: typeof tx) => Promise<unknown>) => run(tx));
    const resized: StoredMealPlan = { ...plan, portionScale: 1.3, updatedAt: new Date("2026-11-10T10:00:00.000Z") };
    const result = await new PrismaMealPlanRepository(client({}, { $transaction })).update(resized, plan.updatedAt);

    expect(result).toBe("updated");
    expect(updateMany.mock.calls[0]?.[0].where).toEqual({ id: ids.plan, userId: ids.user, updatedAt: plan.updatedAt });
    expect(updateMany.mock.calls[0]?.[0].data).toMatchObject({ portionScale: 1.3, updatedAt: resized.updatedAt });
    const args = update.mock.calls[0]?.[0];
    expect(args.where).toEqual({ id: ids.plan });
    expect(args.data.meals.deleteMany).toEqual({});
    expect(args.data.meals.create).toHaveLength(1);
  });

  it("reports a concurrent change as a conflict and another user's plan as missing, without writing meals", async () => {
    for (const [existing, expected] of [[{ id: ids.plan }, "conflict"], [null, "missing"]] as const) {
      const update = vi.fn();
      const tx = { mealPlan: { updateMany: vi.fn().mockResolvedValue({ count: 0 }), update, findFirst: vi.fn().mockResolvedValue(existing) } };
      const $transaction = vi.fn(async (run: (inner: typeof tx) => Promise<unknown>) => run(tx));
      expect(await new PrismaMealPlanRepository(client({}, { $transaction })).update(plan, plan.updatedAt)).toBe(expected);
      expect(update).not.toHaveBeenCalled();
    }
  });

  it("lists only the user's finished plans, newest first, with dish titles in plan order", async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: ids.plan,
        status: MealPlanStatus.READY,
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
        budget: new Prisma.Decimal("250.00"),
        totalPrice: new Prisma.Decimal("199.40"),
        servings: 2,
        portionScale: new Prisma.Decimal("0.750"),
        branchId: null,
        catalogProvider: "mock",
        meals: [
          { title: "Друга", instructions: { position: 1 } },
          { title: "Перша", instructions: { position: 0 } },
        ],
      },
    ]);
    const items = await new PrismaMealPlanRepository(client({ findMany })).list(ids.user, 20);
    const query = findMany.mock.calls[0]?.[0];
    expect(query.where).toEqual({ userId: ids.user, status: { in: [MealPlanStatus.READY, MealPlanStatus.OVER_BUDGET] } });
    expect(query.orderBy).toEqual({ createdAt: "desc" });
    expect(query.take).toBe(20);
    expect(items).toEqual([
      {
        id: ids.plan,
        status: "ready",
        createdAt: plan.createdAt,
        updatedAt: plan.updatedAt,
        budget: 250,
        totalPrice: 199.4,
        servings: 2,
        portionScale: 0.75,
        branchId: null,
        catalogProvider: "mock",
        dishTitles: ["Перша", "Друга"],
      },
    ]);
  });
});
