import { preferenceAppliances } from "../preferences/demoPreferences.js";
import {
  MealPlanHttpError,
  type AllergenWarningReason,
  type MealSlot,
  type NutritionSource,
  type PlanUnit,
  type ProductCard,
  type ShoppingItem,
} from "./mealPlanClient.js";
import { catalogErrorMessage } from "../silpo/catalogErrors.js";

const unitLabel: Record<PlanUnit, string> = { g: "г", kg: "кг", ml: "мл", l: "л", pcs: "шт" };
const slotLabel: Record<MealSlot, string> = { breakfast: "Сніданок", lunch: "Обід", dinner: "Вечеря", snack: "Перекус" };
const allergenLabel: Record<string, string> = {
  peanuts: "арахіс", tree_nuts: "горіхи", lactose: "лактоза", gluten: "глютен",
  seafood: "морепродукти", eggs: "яйця", soy: "соя", other: "інші алергени",
};

/** Ukrainian plural form of a noun after a count: one (1, 21), few (2–4, 22–24) or many (0, 5–20, 25…). */
export function pluralUk(count: number, one: string, few: string, many: string): string {
  const lastTwo = Math.abs(count) % 100;
  const last = lastTwo % 10;
  if (last === 1 && lastTwo !== 11) return one;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

/** "1 порція", "2 порції", "5 порцій", "21 порція" — Ukrainian plural of the servings count. */
export const servingsWord = (count: number): string => pluralUk(count, "порція", "порції", "порцій");

export const formatServings = (count: number): string => `${count} ${servingsWord(count)}`;

/** After "на": "на 1 порцію", "на 2 порції", "на 5 порцій". */
export const formatServingsAccusative = (count: number): string => `${count} ${pluralUk(count, "порцію", "порції", "порцій")}`;

/** "1 товар", "3 товари", "5 товарів", "21 товар". */
export const formatGoodsCount = (count: number): string => `${count} ${pluralUk(count, "товар", "товари", "товарів")}`;

export function formatNumber(value: number): string {
  return String(Number(value.toFixed(3))).replace(".", ",");
}

export function formatAmount(amount: number, unit: PlanUnit): string {
  return `${formatNumber(amount)} ${unitLabel[unit]}`;
}

export const formatSlot = (slot: MealSlot): string => slotLabel[slot];
export const formatAllergen = (allergen: string): string => allergenLabel[allergen] ?? allergen;
export const formatAppliance = (value: string): string =>
  preferenceAppliances.find((option) => option.value === value)?.label ?? value;

/** "2 × 500 г · потрібно 750 г · залишок 250 г" — the whole-package breakdown of one purchase. */
export function describePurchase(item: ShoppingItem): string {
  return [
    `${item.quantity} × ${formatAmount(item.packageSize, item.packageUnit)}`,
    `потрібно ${formatAmount(item.requiredAmount, item.baseUnit)}`,
    `залишок ${formatAmount(item.leftoverAmount, item.baseUnit)}`,
  ].join(" · ");
}

/** Stock at the store as the provider reports it; the count is shown only when the store gives one. */
export function describeStock(card: Pick<ProductCard, "inStock" | "stock">): string {
  if (!card.inStock) return "Немає в наявності";
  if (!card.stock) return "Є в наявності";
  return `У наявності: ${formatAmount(card.stock.amount, card.stock.unit)}`;
}

/** "9 листопада 2026 р., 12:00" in the user's local time zone. */
export function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", ...(timeZone ? { timeZone } : {}) })
    .format(new Date(iso));
}

/** Store prices older than this are flagged: Silpo prices and promotions change daily. */
export const PRICE_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Use the oldest product check. Plan edits do not refresh store prices. */
export function pricesCheckedAt(plan: { matchedIngredients: ReadonlyArray<{ match: { checkedAt: string } | null }> }): string | null {
  const checks = plan.matchedIngredients.flatMap((item) => (item.match ? [Date.parse(item.match.checkedAt)] : [])).filter((time) => !Number.isNaN(time));
  return checks.length > 0 ? new Date(Math.min(...checks)).toISOString() : null;
}

export function isPriceStale(checkedAt: string, now: number = Date.now()): boolean {
  const time = Date.parse(checkedAt);
  return !Number.isNaN(time) && now - time > PRICE_STALE_AFTER_MS;
}

/** "стандартна порція" for ×1, otherwise "×1,3" / "×0,75". */
export function formatPortionScale(scale: number): string {
  if (Math.abs(scale - 1) < 1e-9) return "стандартна порція";
  // One press of "Менше" / "Більше" is ±10% of the original portion, so the percentage is shown too.
  const percent = Math.round((scale - 1) * 100);
  return `×${formatNumber(scale)} (${percent > 0 ? "+" : "−"}${Math.abs(percent)}%)`;
}

const sourceLabel: Record<NutritionSource, string> = {
  product: "з даних товару",
  reference_estimate: "довідкова оцінка",
  unknown: "невідомо",
};
export const formatNutritionSource = (source: NutritionSource): string => sourceLabel[source];

/** Rounded nutrient value; kcal without decimals, grams with one. */
export function formatNutrient(value: number, unit: "ккал" | "г"): string {
  return `${unit === "ккал" ? Math.round(value) : formatNumber(Math.round(value * 10) / 10)} ${unit}`;
}

/** Reason-specific allergen warning text (US-5.5); it never claims that a product is safe. */
export function describeAllergenReason(reason: AllergenWarningReason, allergens: string[]): string {
  const names = allergens.map(formatAllergen).join(", ");
  switch (reason) {
    case "possible_trace": return names ? `може містити сліди: ${names}` : "може містити сліди алергенів";
    case "composition_missing": return "склад товару невідомий";
    case "product_not_matched": return "товар не підібрано";
    case "composition_unrecognized": return "склад не вдалося перевірити";
  }
}

/** User-facing text for a failed resize (US-5.8) or replacement (US-6.3); the plan on screen stays unchanged. */
export function describePlanUpdateError(error: unknown, operation: "resize" | "replace"): string {
  if (error instanceof MealPlanHttpError) {
    if (error.status === 401) return "Сесія завершилася. Увійдіть через GitHub і спробуйте ще раз.";
    if (operation === "replace" && error.code === "PRODUCT_NOT_FOUND") return "Придатної заміни немає — інгредієнт лишається без змін.";
    if (error.code === "MEAL_PLAN_NOT_FOUND" || (error.status === 404 && operation === "resize")) return "План не знайдено у вашому акаунті.";
    if (operation === "resize" && error.status === 400 && error.details?.["reason"] === "limit") return "Досягнуто межі зміни порції. Попередні кількості збережено.";
    const catalog = catalogErrorMessage(error.status, true);
    if (catalog) return catalog;
  }
  return operation === "resize"
    ? "Не вдалося перерахувати порцію. Попередні кількості й підсумок збережено."
    : "Не вдалося підібрати заміну. План лишився без змін.";
}

/**
 * What buying this dish alone would cost (US-5.2): whole packages per matched ingredient (`match.quantity`),
 * not the grams used. Products shared between dishes are counted once on the shopping list, so the dish
 * costs can add up to more than the plan total. Unmatched required ingredients are reported, never priced.
 */
export function dishPurchaseCost(
  plan: { dishes: ReadonlyArray<{ dishId: string; ingredients: ReadonlyArray<{ ingredientId: string; optional: boolean }> }>; matchedIngredients: ReadonlyArray<{ dishId: string; ingredientId: string; match: { quantity: number; price: number } | null }> },
  dishId: string,
): { total: number; missingCount: number } {
  const optional = new Set(plan.dishes.find((dish) => dish.dishId === dishId)?.ingredients.filter((item) => item.optional).map((item) => item.ingredientId));
  let cents = 0;
  let missingCount = 0;
  for (const item of plan.matchedIngredients) {
    if (item.dishId !== dishId) continue;
    if (item.match) cents += Math.round(item.match.price * 100) * item.match.quantity;
    else if (!optional.has(item.ingredientId)) missingCount += 1;
  }
  return { total: cents / 100, missingCount };
}

/** Plain-text shopping list for copying, sharing (e.g. to Telegram) or a note app (simplified US-6.5). */
export function shoppingListText(plan: {
  dishes: ReadonlyArray<{ title: string; ingredients: ReadonlyArray<{ ingredientId: string; canonicalName: string }> }>;
  shoppingList: { items: ReadonlyArray<{ name: string; quantity: number; packageSize: number; packageUnit: PlanUnit; lineTotal: number }>; missingIngredientIds: readonly string[]; isComplete: boolean };
  summary: { totalPrice: number; budget: number };
  catalog: { isDemoData: boolean };
}): string {
  const money = (value: number) => `${value.toFixed(2).replace(".", ",")} грн`;
  const names = new Map(plan.dishes.flatMap((dish) => dish.ingredients.map((item) => [item.ingredientId, item.canonicalName] as const)));
  const lines = [`Cooksi · список покупок${plan.catalog.isDemoData ? " (демо-ціни)" : ""}`, `Страви: ${plan.dishes.map((dish) => dish.title).join(", ")}`, ""];
  for (const item of plan.shoppingList.items) {
    lines.push(`☐ ${item.name} — ${item.quantity} × ${formatAmount(item.packageSize, item.packageUnit)} — ${money(item.lineTotal)}`);
  }
  if (plan.shoppingList.missingIngredientIds.length > 0) {
    lines.push("", `Не підібрано: ${plan.shoppingList.missingIngredientIds.map((id) => names.get(id) ?? "інгредієнт").join(", ")}`);
  }
  lines.push("", `${plan.shoppingList.isComplete ? "Разом" : "Знайдені товари"}: ${money(plan.summary.totalPrice)} · бюджет ${money(plan.summary.budget)}`);
  return lines.join("\n");
}
