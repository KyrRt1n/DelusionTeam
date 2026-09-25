import { Prisma, Sex, type PrismaClient, type UserPreferences } from "@prisma/client";
import type { ProfileRepository } from "../../domain/profile/ProfileService.js";
import type { UserProfile } from "../../domain/profile/types.js";
import { UserProfileSchema } from "../../http/schemas/preferences.js";

function toProfile(row: UserPreferences): UserProfile {
  return UserProfileSchema.parse({
    ...row,
    sex: row.sex.toLowerCase(),
    heightCm: row.heightCm.toNumber(),
    weightKg: row.weightKg.toNumber(),
    targetWeightKg: row.targetWeightKg?.toNumber() ?? null,
    budgetPerDay: row.budgetPerDay.toNumber(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

export class PrismaProfileRepository implements ProfileRepository {
  constructor(private readonly client: Pick<PrismaClient, "userPreferences">) {}

  async findByUserId(userId: string): Promise<UserProfile | null> {
    const row = await this.client.userPreferences.findUnique({ where: { userId } });
    return row ? toProfile(row) : null;
  }

  async save(profile: UserProfile): Promise<UserProfile> {
    const data = {
      sex: Sex[profile.sex.toUpperCase() as keyof typeof Sex],
      ageYears: profile.ageYears,
      heightCm: profile.heightCm,
      weightKg: profile.weightKg,
      targetWeightKg: profile.targetWeightKg,
      activityLevel: profile.activityLevel,
      goal: profile.goal,
      manualOverride: profile.manualOverride
        ? {
            kcal: profile.manualOverride.kcal,
            proteinG: profile.manualOverride.proteinG,
            fatG: profile.manualOverride.fatG,
            carbsG: profile.manualOverride.carbsG,
          }
        : Prisma.JsonNull,
      isDemoProfile: profile.isDemoProfile,
      appliances: profile.appliances,
      budgetPerDay: profile.budgetPerDay,
      budgetLevel: profile.budgetLevel,
      servings: profile.servings,
      maxCookingMinutes: profile.maxCookingMinutes,
      allergens: profile.allergens,
      exclusions: profile.exclusions,
      goalFreeText: profile.goalFreeText,
    };
    const row = await this.client.userPreferences.upsert({
      where: { userId: profile.userId },
      create: { ...data, userId: profile.userId },
      update: data,
    });
    return toProfile(row);
  }
}
