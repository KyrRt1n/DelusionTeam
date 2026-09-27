import { Prisma, Sex, type PrismaClient, type UserPreferences } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import type { UserProfile } from "../../domain/profile/types.js";
import { PrismaProfileRepository } from "./PrismaProfileRepository.js";

const userId = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const row: UserPreferences = {
  userId,
  sex: Sex.FEMALE,
  ageYears: 28,
  heightCm: new Prisma.Decimal("168.50"),
  weightKg: new Prisma.Decimal("62.25"),
  targetWeightKg: null,
  activityLevel: "light",
  goal: "maintain",
  manualOverride: null,
  isDemoProfile: false,
  appliances: ["stove"],
  budgetPerDay: new Prisma.Decimal("300.50"),
  budgetLevel: "balanced",
  servings: 2,
  maxCookingMinutes: 30,
  allergens: ["peanuts"],
  exclusions: ["mushrooms"],
  goalFreeText: null,
  updatedAt: new Date("2026-09-25T12:00:00.000Z"),
};

const profile: UserProfile = {
  ...row,
  sex: "female",
  heightCm: 168.5,
  weightKg: 62.25,
  targetWeightKg: null,
  budgetPerDay: 300.5,
  manualOverride: null,
  activityLevel: "light",
  goal: "maintain",
  appliances: ["stove"],
  budgetLevel: "balanced",
  allergens: ["peanuts"],
  updatedAt: "2026-09-25T12:00:00.000Z",
};

function mockClient() {
  const findUnique = vi.fn().mockResolvedValue(row);
  const upsert = vi.fn().mockResolvedValue(row);
  const client = { userPreferences: { findUnique, upsert } } as unknown as Pick<PrismaClient, "userPreferences">;
  return { client, findUnique, upsert };
}

describe("PrismaProfileRepository", () => {
  it("reads persisted decimals and enum values into the API profile shape", async () => {
    const { client, findUnique } = mockClient();
    const repository = new PrismaProfileRepository(client);

    await expect(repository.findByUserId(userId)).resolves.toEqual(profile);
    expect(findUnique).toHaveBeenCalledWith({ where: { userId } });
  });

  it("upserts only the authenticated user's preferences", async () => {
    const { client, upsert } = mockClient();
    const repository = new PrismaProfileRepository(client);

    await expect(repository.save(profile)).resolves.toEqual(profile);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId },
      create: expect.objectContaining({ userId, sex: Sex.FEMALE, budgetPerDay: 300.5 }),
      update: expect.objectContaining({ sex: Sex.FEMALE, budgetPerDay: 300.5 }),
    }));
  });
});
