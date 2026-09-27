export type PreferencesErrors = Partial<Record<"appliances" | "budget", string>>;

export type ProfileValidationValues = {
  age: number;
  height: number;
  weight: number;
  calories: number | "";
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
  if (values.calories !== "" && (!Number.isFinite(values.calories) || values.calories <= 0)) {
    errors.calories = "Калорійність має бути більшою за 0";
  }

  return errors;
}
