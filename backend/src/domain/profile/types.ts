export const SEX_VALUES = ["male", "female", "unspecified"] as const;
export type Sex = (typeof SEX_VALUES)[number];

export const ACTIVITY_LEVEL_VALUES = [
  "sedentary",
  "light",
  "moderate",
  "high",
  "very_high",
] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVEL_VALUES)[number];

export const GOAL_VALUES = ["lose_weight", "maintain", "gain_muscle"] as const;
export type Goal = (typeof GOAL_VALUES)[number];

export const APPLIANCE_VALUES = [
  "stove",
  "oven",
  "microwave",
  "slow_cooker",
  "air_fryer",
  "kettle",
  "blender",
  "fridge",
] as const;
export type Appliance = (typeof APPLIANCE_VALUES)[number];

export const ALLERGEN_VALUES = [
  "peanuts",
  "tree_nuts",
  "lactose",
  "gluten",
  "seafood",
  "eggs",
  "soy",
  "other",
] as const;
export type Allergen = (typeof ALLERGEN_VALUES)[number];

export const BUDGET_LEVEL_VALUES = ["economy", "balanced", "premium"] as const;
export type BudgetLevel = (typeof BUDGET_LEVEL_VALUES)[number];

export interface ManualNutritionOverride {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface UserProfile {
  userId: string;
  sex: Sex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number | null;
  activityLevel: ActivityLevel;
  goal: Goal;
  manualOverride: ManualNutritionOverride | null;
  isDemoProfile: boolean;
  appliances: Appliance[];
  budgetPerDay: number;
  budgetLevel: BudgetLevel | null;
  servings: number;
  maxCookingMinutes: number;
  allergens: Allergen[];
  exclusions: string[];
  goalFreeText: string | null;
  updatedAt: string;
}

export type ProfileUpdateInput = Omit<UserProfile, "userId" | "updatedAt">;
