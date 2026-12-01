export type PreferencesErrors = Partial<Record<"appliances" | "budget", string>>;

export type ProfileValidationValues = {
  age: number;
  height: number;
  weight: number;
};

export type ProfileErrors = Partial<Record<keyof ProfileValidationValues, string>>;

export function validatePreferences(values: { appliances: string[]; budget: number }): PreferencesErrors {
  const errors: PreferencesErrors = {};

  if (values.appliances.length === 0) {
    errors.appliances = "Оберіть хоча б один кухонний прилад";
  }
  if (!Number.isFinite(values.budget) || values.budget <= 0) {
    errors.budget = "Вкажіть бюджет, більший за 0 грн";
  } else if (values.budget > 100_000) {
    errors.budget = "Бюджет не може перевищувати 100 000 грн";
  }

  return errors;
}

export function validateExclusionCandidate(value: string, exclusions: string[]): string {
  const normalizedValue = value.trim().toLocaleLowerCase("uk");

  if (!normalizedValue) return "Введіть назву інгредієнта";
  if (normalizedValue.length > 40) return "Назва має містити не більше 40 символів";
  if (exclusions.some((item) => item.toLocaleLowerCase("uk") === normalizedValue)) {
    return "Цей інгредієнт уже додано";
  }

  return "";
}

export function validateProfile(values: ProfileValidationValues): ProfileErrors {
  const errors: ProfileErrors = {};

  if (!Number.isInteger(values.age) || values.age < 14 || values.age > 100) {
    errors.age = "Вкажіть цілий вік від 14 до 100 років";
  }
  if (!Number.isFinite(values.height) || values.height < 100 || values.height > 250) {
    errors.height = "Вкажіть зріст від 100 до 250 см";
  }
  if (!Number.isFinite(values.weight) || values.weight < 30 || values.weight > 300) {
    errors.weight = "Вкажіть вагу від 30 до 300 кг";
  }
  return errors;
}

export type NutritionOverrideValues = { kcal: number; proteinG: number; fatG: number; carbsG: number };
export type NutritionOverrideErrors = Partial<Record<keyof NutritionOverrideValues, string>>;

/** Bounds of UserProfile.manualOverride (docs/API_CONTRACTS.md, AC-US-3.5-02); the API validates them again. */
export const NUTRITION_OVERRIDE_LIMITS: Record<keyof NutritionOverrideValues, { label: string; min: number; max: number; unit: string }> = {
  kcal: { label: "калорії", min: 800, max: 6000, unit: "ккал" },
  proteinG: { label: "білки", min: 0, max: 500, unit: "г" },
  fatG: { label: "жири", min: 0, max: 400, unit: "г" },
  carbsG: { label: "вуглеводи", min: 0, max: 900, unit: "г" },
};

export function validateNutritionOverride(values: NutritionOverrideValues): NutritionOverrideErrors {
  const errors: NutritionOverrideErrors = {};
  for (const key of Object.keys(NUTRITION_OVERRIDE_LIMITS) as Array<keyof NutritionOverrideValues>) {
    const { label, min, max, unit } = NUTRITION_OVERRIDE_LIMITS[key];
    const value = values[key];
    if (!Number.isFinite(value) || value < min || value > max) errors[key] = `Вкажіть ${label} від ${min} до ${max} ${unit}`;
  }
  return errors;
}

/** Calories implied by the macros (4/9/4 kcal per gram), to hint at an inconsistent manual target. */
export function kcalFromMacros(values: Pick<NutritionOverrideValues, "proteinG" | "fatG" | "carbsG">): number {
  return Math.round(values.proteinG * 4 + values.fatG * 9 + values.carbsG * 4);
}
