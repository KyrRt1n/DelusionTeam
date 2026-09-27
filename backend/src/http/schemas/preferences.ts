import { z } from "zod";
import {
  ACTIVITY_LEVEL_VALUES,
  ALLERGEN_VALUES,
  APPLIANCE_VALUES,
  BUDGET_LEVEL_VALUES,
  GOAL_VALUES,
  SEX_VALUES,
} from "../../domain/profile/types.js";

export const UserProfileSchema = z.object({
  userId: z.string().uuid(),
  sex: z.enum(SEX_VALUES),
  ageYears: z.number().int().min(14).max(100),
  heightCm: z.number().min(100).max(250),
  weightKg: z.number().min(30).max(300),
  targetWeightKg: z.number().min(30).max(300).nullable(),
  activityLevel: z.enum(ACTIVITY_LEVEL_VALUES),
  goal: z.enum(GOAL_VALUES),
  manualOverride: z
    .object({
      kcal: z.number().min(800).max(6000),
      proteinG: z.number().min(0).max(500),
      fatG: z.number().min(0).max(400),
      carbsG: z.number().min(0).max(900),
    })
    .nullable(),
  isDemoProfile: z.boolean(),
  appliances: z.array(z.enum(APPLIANCE_VALUES)).min(1),
  budgetPerDay: z.number().positive().max(100000),
  budgetLevel: z.enum(BUDGET_LEVEL_VALUES).nullable(),
  servings: z.number().int().min(1).max(12),
  maxCookingMinutes: z.number().int().min(5).max(240),
  allergens: z.array(z.enum(ALLERGEN_VALUES)),
  exclusions: z.array(z.string().min(1).max(80)),
  goalFreeText: z.string().max(280).nullable(),
  updatedAt: z.string().datetime(),
});

export const UserProfileUpdateSchema = UserProfileSchema.partial({
  userId: true,
  updatedAt: true,
});
