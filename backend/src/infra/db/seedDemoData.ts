// Demo data for a fresh local database (Code Freeze reproducibility): two demo accounts with saved
// settings and a few saved meal plans built from the mock catalog, so the app is not empty after setup.
// Idempotent: re-running replaces only the demo accounts' own data. Never touches other users.

import type { PrismaClient } from "@prisma/client";
import { MealPlanner } from "../../domain/planning/MealPlanner.js";
import { MealPlanService } from "../../domain/planning/MealPlanService.js";
import { ProfileService } from "../../domain/profile/ProfileService.js";
import type { ProfileUpdateInput } from "../../domain/profile/types.js";
import { UserProfileUpdateSchema } from "../../http/schemas/preferences.js";
import { DEMO_ACCOUNTS, type DemoAccountKey } from "../auth/demoAccounts.js";
import { MockCatalogAdapter } from "../catalog/MockCatalogAdapter.js";
import { PrismaMealPlanRepository } from "./PrismaMealPlanRepository.js";
import { PrismaProfileRepository } from "./PrismaProfileRepository.js";

/** Mock-catalog branch the demo plans are matched in (one of MOCK_BRANCHES). */
export const DEMO_BRANCH_ID = "vasylkivska";

export const DEMO_PROFILES: Record<DemoAccountKey, ProfileUpdateInput> = {
  // The persona of the demo scenario (docs/06-risks-demo-and-dod.md).
  student: {
    sex: "unspecified", ageYears: 19, heightCm: 176, weightKg: 68, targetWeightKg: null, activityLevel: "light",
    goal: "maintain", manualOverride: null, isDemoProfile: false, appliances: ["stove", "microwave"], budgetPerDay: 400,
    budgetLevel: null, servings: 2, maxCookingMinutes: 30, allergens: ["peanuts"], exclusions: ["Гриби"], goalFreeText: null,
  },
  athlete: {
    sex: "male", ageYears: 22, heightCm: 182, weightKg: 80, targetWeightKg: 84, activityLevel: "high",
    goal: "gain_muscle", manualOverride: null, isDemoProfile: false, appliances: ["stove", "oven"], budgetPerDay: 500,
    budgetLevel: null, servings: 1, maxCookingMinutes: 45, allergens: [], exclusions: [], goalFreeText: null,
  },
};

/** Saved plans per account; successive plans rotate dishes, so the history shows different menus. */
const PLANS_PER_ACCOUNT: Record<DemoAccountKey, number> = { student: 2, athlete: 1 };

export interface SeedSummary {
  users: number;
  plans: number;
}

export async function seedDemoData(prisma: PrismaClient): Promise<SeedSummary> {
  const ids = Object.values(DEMO_ACCOUNTS).map((account) => account.id);
  for (const account of Object.values(DEMO_ACCOUNTS)) {
    await prisma.user.upsert({
      where: { id: account.id },
      create: { id: account.id, displayName: account.displayName },
      update: { displayName: account.displayName },
    });
  }
  await prisma.mealPlan.deleteMany({ where: { userId: { in: ids } } });

  const profiles = new ProfileService(new PrismaProfileRepository(prisma));
  const catalog = new MockCatalogAdapter();
  const context = { catalog, provider: "mock" as const, isDemoData: true };
  // No Codex generation: the seed must be deterministic and work offline.
  const plans = new MealPlanService(new PrismaMealPlanRepository(prisma), new MealPlanner(), async () => context);

  let created = 0;
  for (const key of Object.keys(DEMO_ACCOUNTS) as DemoAccountKey[]) {
    const input = UserProfileUpdateSchema.parse(DEMO_PROFILES[key]);
    const profile = await profiles.update(DEMO_ACCOUNTS[key].id, input);
    for (let index = 0; index < PLANS_PER_ACCOUNT[key]; index += 1) {
      await plans.create(profile, DEMO_BRANCH_ID, context, (plan) => plan);
      created += 1;
    }
  }
  return { users: ids.length, plans: created };
}
