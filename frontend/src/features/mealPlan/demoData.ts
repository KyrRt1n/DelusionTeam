import type { Alternative, MealPlanForm, StoreId } from "./types.js";

export const stores: Record<StoreId, { name: string; meta: string }> = {
  vasylkivska: {
    name: "Сільпо, вул. Велика Васильківська",
    meta: "Голосіївський район · Самовивіз",
  },
  antonovycha: {
    name: "Сільпо, вул. Антоновича",
    meta: "Печерський район · Самовивіз",
  },
};

export const applianceOptions = ["Плита", "Духовка", "Мікрохвильовка", "Блендер"] as const;
export const timeOptions = [15, 30, 45, 60] as const;
export const progressLabels = ["Магазин", "Умови", "Обмеження", "Перевірка"] as const;

export const initialMealPlanForm: MealPlanForm = {
  storeId: "vasylkivska",
  appliances: ["Плита"],
  budget: 250,
  servings: 2,
  maxMinutes: 30,
  goal: "Підтримання",
  priority: "Більше білка",
  peanutExcluded: true,
  exclusions: "Гриби",
  wish: "",
};

export const turkeyAlternative: Alternative = {
  id: "turkey",
  name: "Філе індички охолоджене",
  pack: "450 г · потрібно 400 г · залишок 50 г",
  price: 105,
  protein: "44 г білка*",
  note: "Рекомендована demo-заміна",
};

export const alternatives: Alternative[] = [
  turkeyAlternative,
  {
    id: "thigh",
    name: "Стегно куряче без кістки",
    pack: "450 г · потрібно 400 г · залишок 50 г",
    price: 112,
    protein: "38 г білка*",
    note: "Доступність: demo",
  },
  {
    id: "organic",
    name: "Філе куряче органічне",
    pack: "500 г · потрібно 400 г · залишок 100 г",
    price: 135,
    protein: "Немає даних",
    note: "Доступність: demo",
  },
];

export const recipeSteps = [
  ["Зваріть гречку", "Промийте крупу, залийте водою та варіть під кришкою приблизно 15 хвилин."],
  ["Підготуйте філе", "Наріжте філе, додайте спеції та обсмажте на плиті до готовності."],
  ["Приготуйте овочі", "Розігрійте овочеву суміш на пательні або у мікрохвильовці."],
  ["Подайте страву", "Викладіть гречку, філе й овочі та додайте свіжу зелень."],
] as const;

export const formatMoney = (value: number) => `${value.toFixed(2).replace(".", ",")} грн`;
