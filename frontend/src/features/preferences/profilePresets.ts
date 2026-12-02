import type { ProfileUpdate } from "./preferencesClient.js";

/**
 * Ready-made profiles for a quick start or a demo, applied to the signed-in user's own profile.
 * Values mirror the demo personas of the seed (backend/src/infra/db/seedDemoData.ts, docs/06-risks-demo-and-dod.md).
 */
export const PROFILE_PRESETS = [
  {
    key: "student",
    label: "Студент",
    summary: "Плита й мікрохвильовка · 400 грн на день · 2 порції · до 30 хв · без арахісу й грибів",
    profile: {
      sex: "unspecified", ageYears: 19, heightCm: 176, weightKg: 68, targetWeightKg: null, activityLevel: "light",
      goal: "maintain", manualOverride: null, isDemoProfile: false, appliances: ["stove", "microwave"], budgetPerDay: 400,
      budgetLevel: null, servings: 2, maxCookingMinutes: 30, allergens: ["peanuts"], exclusions: ["Гриби"], goalFreeText: null,
    },
  },
  {
    key: "athlete",
    label: "Спортсмен",
    summary: "Плита й духовка · 500 грн на день · 1 порція · до 45 хв · ціль «набір маси»",
    profile: {
      sex: "male", ageYears: 22, heightCm: 182, weightKg: 80, targetWeightKg: 84, activityLevel: "high",
      goal: "gain_muscle", manualOverride: null, isDemoProfile: false, appliances: ["stove", "oven"], budgetPerDay: 500,
      budgetLevel: null, servings: 1, maxCookingMinutes: 45, allergens: [], exclusions: [], goalFreeText: null,
    },
  },
] as const satisfies ReadonlyArray<{ key: string; label: string; summary: string; profile: ProfileUpdate }>;

export type ProfilePresetKey = (typeof PROFILE_PRESETS)[number]["key"];

/** A fresh, mutable copy, so editing the draft never touches the preset. */
export function presetProfile(key: ProfilePresetKey): ProfileUpdate {
  const preset = PROFILE_PRESETS.find((candidate) => candidate.key === key) ?? PROFILE_PRESETS[0];
  const { profile } = preset;
  return { ...profile, appliances: [...profile.appliances], allergens: [...profile.allergens], exclusions: [...profile.exclusions] };
}
