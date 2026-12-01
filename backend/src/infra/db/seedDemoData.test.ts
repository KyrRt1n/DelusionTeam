import { describe, expect, it } from "vitest";
import { createMealMenu } from "../../domain/planning/createMealMenu.js";
import { MealPlanner } from "../../domain/planning/MealPlanner.js";
import { UserProfileUpdateSchema } from "../../http/schemas/preferences.js";
import { DEMO_ACCOUNTS, DEMO_ACCOUNT_KEYS } from "../auth/demoAccounts.js";
import { MockCatalogAdapter } from "../catalog/MockCatalogAdapter.js";
import { DEMO_BRANCH_ID, DEMO_PROFILES } from "./seedDemoData.js";

// The seed must never fail on a fresh database: every demo profile is valid and gets a two-dish plan offline.
describe("demo seed data", () => {
  for (const key of DEMO_ACCOUNT_KEYS) {
    it(`${key}: valid profile and a two-dish plan from the mock catalog`, async () => {
      expect(UserProfileUpdateSchema.safeParse(DEMO_PROFILES[key]).success).toBe(true);
      const profile = { ...DEMO_PROFILES[key], userId: DEMO_ACCOUNTS[key].id, updatedAt: "2026-12-01T00:00:00.000Z" };
      const context = { catalog: new MockCatalogAdapter(), provider: "mock" as const, isDemoData: true };
      const menu = await createMealMenu(profile, DEMO_BRANCH_ID, context, new MealPlanner());
      expect(menu.dishes).toHaveLength(2);
      expect(menu.isOverBudget).toBe(false);
    });
  }
});
