export const preferenceAppliances = [
  { value: "stove", label: "Плита" }, { value: "oven", label: "Духовка" },
  { value: "microwave", label: "Мікрохвильовка" }, { value: "slow_cooker", label: "Мультиварка" },
  { value: "air_fryer", label: "Аерогриль" }, { value: "kettle", label: "Чайник" },
  { value: "blender", label: "Блендер" }, { value: "fridge", label: "Холодильник" },
] as const;
export const preferenceGoals = [
  { value: "lose_weight", label: "Схуднення" },
  { value: "maintain", label: "Підтримання" },
  { value: "gain_muscle", label: "Набір маси" },
] as const;
export const allergenOptions = [
  { value: "peanuts", label: "Арахіс" }, { value: "tree_nuts", label: "Горіхи" },
  { value: "lactose", label: "Лактоза" }, { value: "gluten", label: "Глютен" },
  { value: "seafood", label: "Морепродукти" }, { value: "eggs", label: "Яйця" },
  { value: "soy", label: "Соя" }, { value: "other", label: "Інші алергени" },
] as const;
export const profileSexOptions = [
  { value: "female", label: "Жінка" }, { value: "male", label: "Чоловік" },
  { value: "unspecified", label: "Не вказувати" },
] as const;
export const activityOptions = [
  { value: "sedentary", label: "Низька" }, { value: "light", label: "Легка" },
  { value: "moderate", label: "Помірна" }, { value: "high", label: "Висока" },
  { value: "very_high", label: "Дуже висока" },
] as const;
