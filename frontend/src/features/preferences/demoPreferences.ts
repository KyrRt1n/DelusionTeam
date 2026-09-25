export const preferenceAppliances = ["Плита", "Духовка", "Мікрохвильовка", "Блендер"] as const;
export const preferenceGoals = ["Схуднення", "Підтримання", "Набір маси"] as const;
export const preferencePriorities = ["Більше білка", "Економія", "Збалансовано"] as const;
export const allergenOptions = ["Арахіс", "Молоко", "Яйця", "Глютен", "Риба", "Морепродукти"] as const;

export type PreferenceGoal = (typeof preferenceGoals)[number];
export type PreferencePriority = (typeof preferencePriorities)[number];
export type ActivityLevel = "Низька" | "Помірна" | "Висока";
export type ProfileSex = "Жінка" | "Чоловік" | "Не вказувати";
