import { activityOptions, allergenOptions, preferenceAppliances, preferenceGoals, profileSexOptions } from "./demoPreferences.js";

export type ProfileUpdate = {
  sex: "male" | "female" | "unspecified";
  ageYears: number;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number | null;
  activityLevel: "sedentary" | "light" | "moderate" | "high" | "very_high";
  goal: "lose_weight" | "maintain" | "gain_muscle";
  manualOverride: { kcal: number; proteinG: number; fatG: number; carbsG: number } | null;
  isDemoProfile: boolean;
  appliances: Array<"stove" | "oven" | "microwave" | "slow_cooker" | "air_fryer" | "kettle" | "blender" | "fridge">;
  budgetPerDay: number;
  budgetLevel: "economy" | "balanced" | "premium" | null;
  servings: number;
  maxCookingMinutes: number;
  allergens: Array<"peanuts" | "tree_nuts" | "lactose" | "gluten" | "seafood" | "eggs" | "soy" | "other">;
  exclusions: string[];
  goalFreeText: string | null;
};

export type UserProfile = ProfileUpdate & { userId: string; updatedAt: string };
export type PreferencesResult =
  | { status: "ready"; profile: UserProfile }
  | { status: "missing" }
  | { status: "unauthorized" };

export const initialProfile: ProfileUpdate = {
  sex: "male",
  ageYears: 25,
  heightCm: 180,
  weightKg: 73,
  targetWeightKg: null,
  activityLevel: "moderate",
  goal: "maintain",
  manualOverride: null,
  isDemoProfile: true,
  appliances: ["stove"],
  budgetPerDay: 250,
  budgetLevel: null,
  servings: 2,
  maxCookingMinutes: 30,
  allergens: [],
  exclusions: [],
  goalFreeText: null,
};

export function editableProfile(profile: ProfileUpdate): ProfileUpdate {
  const input = { ...profile } as ProfileUpdate & Partial<Pick<UserProfile, "userId" | "updatedAt">>;
  delete input.userId;
  delete input.updatedAt;
  return input;
}

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class PreferencesHttpError extends Error {
  constructor(readonly status: number, operation: "load" | "save") {
    super(`Unable to ${operation} preferences (${status})`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isOption(value: unknown, options: readonly { value: string }[]): boolean {
  return typeof value === "string" && options.some((option) => option.value === value);
}

function isNutritionOverride(value: unknown): boolean {
  return value === null || (isRecord(value)
    && ["kcal", "proteinG", "fatG", "carbsG"].every((key) => typeof value[key] === "number" && Number.isFinite(value[key])));
}

function isUserProfile(value: unknown): value is UserProfile {
  if (!isRecord(value)) return false;
  const numeric = ["ageYears", "heightCm", "weightKg", "budgetPerDay", "servings", "maxCookingMinutes"];
  const strings = ["userId", "updatedAt", "sex", "activityLevel", "goal"];
  const arrays = ["appliances", "allergens", "exclusions"];
  return numeric.every((key) => typeof value[key] === "number" && Number.isFinite(value[key]))
    && strings.every((key) => typeof value[key] === "string")
    && arrays.every((key) => Array.isArray(value[key]) && value[key].every((item: unknown) => typeof item === "string"))
    && isOption(value["sex"], profileSexOptions)
    && isOption(value["activityLevel"], activityOptions)
    && isOption(value["goal"], preferenceGoals)
    && Array.isArray(value["appliances"]) && value["appliances"].every((item: unknown) => isOption(item, preferenceAppliances))
    && Array.isArray(value["allergens"]) && value["allergens"].every((item: unknown) => isOption(item, allergenOptions))
    && typeof value["isDemoProfile"] === "boolean"
    && (value["targetWeightKg"] === null || typeof value["targetWeightKg"] === "number")
    && (value["budgetLevel"] === null || ["economy", "balanced", "premium"].includes(String(value["budgetLevel"])))
    && (value["goalFreeText"] === null || typeof value["goalFreeText"] === "string")
    && isNutritionOverride(value["manualOverride"]);
}

/** The editable part of a profile, e.g. a Settings draft kept in this browser tab. */
export function isProfileUpdate(value: unknown): value is ProfileUpdate {
  return isRecord(value) && isUserProfile({ ...value, userId: "draft", updatedAt: "draft" });
}

async function readProfile(response: Response): Promise<UserProfile> {
  const value: unknown = await response.json();
  if (!isUserProfile(value)) throw new Error("Invalid preferences response");
  return value;
}

export async function getPreferences(request: Request = fetch): Promise<PreferencesResult> {
  const response = await request("/api/preferences", { credentials: "include" });
  if (response.status === 401) return { status: "unauthorized" };
  if (response.status === 404) {
    const body: unknown = await response.json();
    if (isRecord(body) && isRecord(body["error"]) && body["error"]["code"] === "PROFILE_NOT_FOUND") {
      return { status: "missing" };
    }
  }
  if (!response.ok) throw new PreferencesHttpError(response.status, "load");
  return { status: "ready", profile: await readProfile(response) };
}

export async function savePreferences(profile: ProfileUpdate, request: Request = fetch): Promise<UserProfile> {
  const response = await request("/api/preferences", {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(editableProfile(profile)),
  });
  if (!response.ok) throw new PreferencesHttpError(response.status, "save");
  return readProfile(response);
}

/** Daily target computed by the backend from a profile draft (BMR → TDEE → goal → macros); nothing is stored. */
export type NutritionTarget = {
  bmrKcal: number;
  tdeeKcal: number;
  targetKcal: number;
  targetProteinG: number;
  targetFatG: number;
  targetCarbsG: number;
  isManualOverride: boolean;
};

export function isNutritionTarget(value: unknown): value is NutritionTarget {
  if (!isRecord(value)) return false;
  const numbers = ["bmrKcal", "tdeeKcal", "targetKcal", "targetProteinG", "targetFatG", "targetCarbsG"] as const;
  return numbers.every((key) => typeof value[key] === "number" && Number.isFinite(value[key]) && (value[key] as number) >= 0)
    && typeof value["isManualOverride"] === "boolean";
}

export async function getNutritionTarget(profile: ProfileUpdate, request: Request = fetch): Promise<NutritionTarget> {
  const response = await request("/api/preferences/nutrition-target", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(editableProfile(profile)),
  });
  if (!response.ok) throw new PreferencesHttpError(response.status, "load");
  const value: unknown = await response.json();
  if (!isNutritionTarget(value)) throw new Error("Invalid nutrition target response");
  return value;
}
