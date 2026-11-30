import type { MealPlanForm } from "./types.js";

/** Fixed store shown only by the frontend-only demo cart pages (not used for real plans). */
export const demoStore = {
  name: "Сільпо, вул. Велика Васильківська",
  meta: "Голосіївський район · Самовивіз",
};

export const applianceOptions = ["Плита", "Духовка", "Мікрохвильовка", "Блендер"] as const;
export const timeOptions = [
  { value: 15, label: "15 хв" },
  { value: 30, label: "30 хв" },
  { value: 45, label: "45 хв" },
  { value: 60, label: "До 1 години" },
  { value: 240, label: "Без обмежень", fullWidth: true },
] as const;

export function normalizeCookingTimeLimit(minutes: number): number {
  if (minutes <= 15) return 15;
  if (minutes <= 30) return 30;
  if (minutes <= 45) return 45;
  if (minutes <= 60) return 60;
  return 240;
}
export const progressLabels = ["Магазин", "Умови", "Обмеження", "Перевірка"] as const;
export const demoServings = 2;
/** Same upper bound as the profile API (servings 1..12) in Settings and in the wizard. */
export const MAX_SERVINGS = 12;

export const initialMealPlanForm: MealPlanForm = {
  storeId: "",
  storeName: "",
  storeMeta: "",
  storeProvider: null,
  appliances: ["Плита"],
  budget: 250,
  servings: 2,
  maxMinutes: 30,
  goal: "Підтримання",
  priority: "Більше білка",
  allergens: ["peanuts"],
  exclusions: "Гриби",
  wish: "",
};

export const recipeSteps = [
  ["Зваріть гречку", "Промийте крупу, залийте водою та варіть під кришкою приблизно 15 хвилин."],
  ["Підготуйте філе", "Наріжте філе, додайте спеції та обсмажте на плиті до готовності."],
  ["Приготуйте овочі", "Розігрійте овочеву суміш на пательні або у мікрохвильовці."],
  ["Подайте страву", "Викладіть гречку, філе й овочі та додайте свіжу зелень."],
] as const;

export const omeletteRecipeSteps = [
  ["Підготуйте зелень і томати", "Промийте зелень і томати, обсушіть та наріжте невеликими шматочками."],
  ["Збийте яєчну суміш", "Збийте яйця з дрібкою солі та перцю до легкої однорідної піни."],
  ["Додайте тунець", "Злийте рідину з тунця, обережно розімніть його виделкою та додайте до яєчної суміші."],
  ["Обсмажте омлет", "Готуйте суміш на середньому вогні під кришкою, додавши томати та зелень."],
  ["Подайте", "Зніміть омлет з вогню, розділіть на дві порції та подавайте теплим."],
] as const;

export const omeletteProducts = [
  { icon: "egg", name: "Яйця курячі", meta: "10 шт · використано 4 шт · залишок 6 шт", price: 58.5 },
  { icon: "fish", name: "Тунець у власному соку", meta: "160 г · використано 140 г · залишок 20 г", price: 74.9 },
  { icon: "greens", name: "Мікс свіжої зелені", meta: "100 г · використано 60 г · залишок 40 г", price: 36.4 },
  { icon: "tomato", name: "Томати чері", meta: "250 г · використано 150 г · залишок 100 г", price: 28.9 },
  { icon: "oil", name: "Олія", meta: "15 мл із домашніх запасів", price: 0 },
  { icon: "spices", name: "Сіль і спеції", meta: "Із домашніх запасів", price: 0 },
] satisfies import("./types.js").DemoProduct[];

export const formatMoney = (value: number) => `${value.toFixed(2).replace(".", ",")} грн`;

export const omeletteTotal = omeletteProducts.reduce((sum, product) => sum + product.price, 0);

export const formatDemoBudgetStatus = (budget: number, total: number) => budget < total
  ? `Демо-приклад не вкладається у вибраний бюджет · не вистачає ${formatMoney(total - budget)}`
  : formatMoney(budget - total);
