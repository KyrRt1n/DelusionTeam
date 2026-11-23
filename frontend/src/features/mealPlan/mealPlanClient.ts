// HTTP client for /api/meal-plans: create, load, list, replace a product (recalculate) and resize.
// Every response is validated structurally at the boundary (mirrors backend/src/http/schemas/mealPlans.ts);
// anything unexpected is rejected instead of being rendered.

export type PlanUnit = "g" | "kg" | "ml" | "l" | "pcs";
export type BaseUnit = "g" | "ml" | "pcs";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export type Allergen = "peanuts" | "tree_nuts" | "lactose" | "gluten" | "seafood" | "eggs" | "soy" | "other";
export type NutritionSource = "product" | "reference_estimate" | "unknown";
export type AllergenWarningReason = "product_not_matched" | "composition_missing" | "possible_trace" | "composition_unrecognized";

export type NutritionInfo = { kcal: number; proteinG: number; fatG: number; carbsG: number };
export type NutritionTotals = {
  /** null when no ingredient has data: values are never shown as zeros */
  perServing: NutritionInfo | null;
  total: NutritionInfo | null;
  isComplete: boolean;
  source: NutritionSource;
  unknownIngredientIds: string[];
};
export type AllergenRisk = {
  status: "none_detected" | "warning";
  relevantAllergens: Allergen[];
  warningReasons: AllergenWarningReason[];
};
export type CatalogInfo = { provider: "mock" | "silpo"; isDemoData: boolean };
export type PortionInfo = { scale: number; canMakeSmaller: boolean; canMakeLarger: boolean };

export type PlanIngredient = { ingredientId: string; canonicalName: string; amount: number; unit: PlanUnit; optional: boolean };
export type PlanDish = {
  dishId: string;
  title: string;
  mealSlot: MealSlot;
  requiredAppliances: string[];
  minutes: number;
  ingredients: PlanIngredient[];
  steps: Array<{ order: number; instruction: string }>;
  containsAllergens: string[];
  nutrition: NutritionTotals;
};
export type PlanMatch = {
  ingredientId: string;
  providerProductId: string;
  name: string;
  packageSize: number;
  packageUnit: PlanUnit;
  quantity: number;
  price: number;
  inStock: true;
  checkedAt: string;
};
export type MatchedIngredient = {
  dishId: string;
  ingredientId: string;
  match: PlanMatch | null;
  replacementOf: string | null;
  nutrition: { source: NutritionSource; perServing: NutritionInfo | null };
  allergenRisk: AllergenRisk;
};
export type ShoppingItem = {
  providerProductId: string;
  name: string;
  packageSize: number;
  packageUnit: PlanUnit;
  quantity: number;
  price: number;
  lineTotal: number;
  baseUnit: BaseUnit;
  requiredAmount: number;
  purchasedAmount: number;
  leftoverAmount: number;
  ingredientIds: string[];
  replacementOf: string | null;
};
export type PlanSummaryData = { totalPrice: number; budget: number; isOverBudget: boolean; overBudgetBy: number };
export type MealPlanResult = {
  mealPlanId: string;
  status: "ready" | "over_budget";
  createdAt: string;
  updatedAt: string;
  branchId: string | null;
  catalog: CatalogInfo;
  servings: number;
  portion: PortionInfo;
  allergens: Allergen[];
  nutrition: NutritionTotals;
  dishes: PlanDish[];
  matchedIngredients: MatchedIngredient[];
  shoppingList: { items: ShoppingItem[]; missingIngredientIds: string[]; isComplete: boolean };
  summary: PlanSummaryData;
};
export type MealPlanListItem = {
  mealPlanId: string;
  status: "ready" | "over_budget";
  createdAt: string;
  updatedAt: string;
  budget: number;
  totalPrice: number;
  servings: number;
  portionScale: number;
  branchId: string | null;
  catalog: CatalogInfo;
  dishTitles: string[];
};
export type ResizeDirection = "smaller" | "larger";

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
type Operation = "create" | "load" | "list" | "replace" | "resize";

export class MealPlanHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    operation: Operation,
    readonly details: Record<string, unknown> | null = null,
  ) {
    super(`Unable to ${operation} the meal plan (${status}${code ? ` ${code}` : ""})`);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isNonNegative = (value: unknown): value is number => isNumber(value) && value >= 0;
const isPositive = (value: unknown): value is number => isNumber(value) && value > 0;
const isDate = (value: unknown): value is string => isString(value) && !Number.isNaN(Date.parse(value));
const isNullableString = (value: unknown): value is string | null => value === null || isString(value);
const UNITS: readonly string[] = ["g", "kg", "ml", "l", "pcs"];
const BASE_UNITS: readonly string[] = ["g", "ml", "pcs"];
const SLOTS: readonly string[] = ["breakfast", "lunch", "dinner", "snack"];
export const ALLERGENS: readonly Allergen[] = ["peanuts", "tree_nuts", "lactose", "gluten", "seafood", "eggs", "soy", "other"];
const SOURCES: readonly string[] = ["product", "reference_estimate", "unknown"];
const REASONS: readonly string[] = ["product_not_matched", "composition_missing", "possible_trace", "composition_unrecognized"];
const isOneOf = (options: readonly string[]) => (value: unknown): value is string => typeof value === "string" && options.includes(value);
const isArrayOf = <T>(value: unknown, guard: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.every(guard);
const isAllergen = (value: unknown): value is Allergen => isOneOf(ALLERGENS)(value);

function isNutritionInfo(value: unknown): value is NutritionInfo {
  return isRecord(value) && ["kcal", "proteinG", "fatG", "carbsG"].every((key) => isNonNegative(value[key]));
}

function isNutritionTotals(value: unknown): value is NutritionTotals {
  const infoOrNull = (item: unknown) => item === null || isNutritionInfo(item);
  return isRecord(value) && infoOrNull(value["perServing"]) && infoOrNull(value["total"])
    && typeof value["isComplete"] === "boolean" && isOneOf(SOURCES)(value["source"])
    && isArrayOf(value["unknownIngredientIds"], isString);
}

function isAllergenRisk(value: unknown): value is AllergenRisk {
  return isRecord(value) && (value["status"] === "none_detected" || value["status"] === "warning")
    && isArrayOf(value["relevantAllergens"], isAllergen) && isArrayOf(value["warningReasons"], isOneOf(REASONS));
}

function isCatalog(value: unknown): value is CatalogInfo {
  return isRecord(value) && (value["provider"] === "mock" || value["provider"] === "silpo") && typeof value["isDemoData"] === "boolean";
}

function isShoppingItem(value: unknown): value is ShoppingItem {
  return isRecord(value)
    && isString(value["providerProductId"]) && isString(value["name"])
    && ["packageSize", "quantity"].every((key) => isPositive(value[key]))
    && ["price", "lineTotal", "requiredAmount", "purchasedAmount", "leftoverAmount"].every((key) => isNonNegative(value[key]))
    && isOneOf(UNITS)(value["packageUnit"]) && isOneOf(BASE_UNITS)(value["baseUnit"])
    && isArrayOf(value["ingredientIds"], isString)
    && isNullableString(value["replacementOf"]);
}

function isDish(value: unknown): value is PlanDish {
  return isRecord(value)
    && isString(value["dishId"]) && isString(value["title"]) && isOneOf(SLOTS)(value["mealSlot"]) && isPositive(value["minutes"])
    && isArrayOf(value["requiredAppliances"], isString) && isArrayOf(value["containsAllergens"], isString)
    && isArrayOf(value["ingredients"], (item): item is PlanIngredient =>
      isRecord(item) && isString(item["ingredientId"]) && isString(item["canonicalName"]) && isPositive(item["amount"])
      && isOneOf(UNITS)(item["unit"]) && typeof item["optional"] === "boolean")
    && isArrayOf(value["steps"], (item): item is { order: number; instruction: string } =>
      isRecord(item) && isNumber(item["order"]) && isString(item["instruction"]))
    && isNutritionTotals(value["nutrition"]);
}

function isMatch(value: unknown): value is PlanMatch {
  return isRecord(value) && isString(value["ingredientId"]) && isString(value["providerProductId"]) && isString(value["name"])
    && isPositive(value["packageSize"]) && isOneOf(UNITS)(value["packageUnit"]) && isPositive(value["quantity"])
    && isNonNegative(value["price"]) && value["inStock"] === true && isDate(value["checkedAt"]);
}

function isMatchedIngredient(value: unknown): value is MatchedIngredient {
  if (!isRecord(value)) return false;
  const nutrition = value["nutrition"];
  return isString(value["dishId"]) && isString(value["ingredientId"])
    && isNullableString(value["replacementOf"])
    && (value["match"] === null || isMatch(value["match"]))
    && isRecord(nutrition) && isOneOf(SOURCES)(nutrition["source"])
    && (nutrition["perServing"] === null || isNutritionInfo(nutrition["perServing"]))
    && isAllergenRisk(value["allergenRisk"]);
}

export function isMealPlanResult(value: unknown): value is MealPlanResult {
  if (!isRecord(value)) return false;
  const list = value["shoppingList"];
  const summary = value["summary"];
  const portion = value["portion"];
  return isString(value["mealPlanId"]) && (value["status"] === "ready" || value["status"] === "over_budget")
    && isDate(value["createdAt"]) && isDate(value["updatedAt"]) && isNullableString(value["branchId"])
    && isCatalog(value["catalog"]) && isPositive(value["servings"])
    && isRecord(portion) && isPositive(portion["scale"])
    && typeof portion["canMakeSmaller"] === "boolean" && typeof portion["canMakeLarger"] === "boolean"
    && isArrayOf(value["allergens"], isAllergen) && isNutritionTotals(value["nutrition"])
    && isArrayOf(value["dishes"], isDish) && isArrayOf(value["matchedIngredients"], isMatchedIngredient)
    && isRecord(list) && isArrayOf(list["items"], isShoppingItem) && isArrayOf(list["missingIngredientIds"], isString)
    && typeof list["isComplete"] === "boolean"
    && isRecord(summary) && isNonNegative(summary["totalPrice"]) && isPositive(summary["budget"])
    && typeof summary["isOverBudget"] === "boolean" && isNonNegative(summary["overBudgetBy"]);
}

export function isMealPlanListItem(value: unknown): value is MealPlanListItem {
  return isRecord(value) && isString(value["mealPlanId"]) && (value["status"] === "ready" || value["status"] === "over_budget")
    && isDate(value["createdAt"]) && isDate(value["updatedAt"])
    && isPositive(value["budget"]) && isNonNegative(value["totalPrice"]) && isPositive(value["servings"]) && isPositive(value["portionScale"])
    && isNullableString(value["branchId"]) && isCatalog(value["catalog"]) && isArrayOf(value["dishTitles"], isString);
}

async function httpError(response: Response, operation: Operation): Promise<MealPlanHttpError> {
  try {
    const body: unknown = await response.json();
    const error = isRecord(body) && isRecord(body["error"]) ? body["error"] : null;
    const code = error && typeof error["code"] === "string" ? error["code"] : null;
    const details = error && isRecord(error["details"]) ? error["details"] : null;
    return new MealPlanHttpError(response.status, code, operation, details);
  } catch {
    return new MealPlanHttpError(response.status, null, operation);
  }
}

async function readPlan(response: Response): Promise<MealPlanResult> {
  const value: unknown = await response.json();
  if (!isMealPlanResult(value)) throw new Error("Invalid meal plan response");
  return value;
}

const jsonPost = (body: unknown): RequestInit => ({
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function createMealPlan(branchId: string, request: Request = fetch): Promise<MealPlanResult> {
  const response = await request("/api/meal-plans", jsonPost({ branchId }));
  if (!response.ok) throw await httpError(response, "create");
  return readPlan(response);
}

/** Resolves to null when the plan does not exist (or belongs to someone else). */
export async function getMealPlan(id: string, request: Request = fetch): Promise<MealPlanResult | null> {
  const response = await request(`/api/meal-plans/${encodeURIComponent(id)}`, { credentials: "include" });
  if (response.status === 404) return null;
  if (!response.ok) throw await httpError(response, "load");
  return readPlan(response);
}

/** The user's own saved plans, newest first (US-5.7). */
export async function listMealPlans(limit = 50, request: Request = fetch): Promise<MealPlanListItem[]> {
  const response = await request(`/api/meal-plans?limit=${Math.min(50, Math.max(1, Math.trunc(limit)))}`, { credentials: "include" });
  if (!response.ok) throw await httpError(response, "list");
  const value: unknown = await response.json();
  if (!isArrayOf(value, isMealPlanListItem)) throw new Error("Invalid meal plan list response");
  return value;
}

/** Replaces the product of one ingredient with the cheapest acceptable alternative (US-6.3). */
export async function replaceProduct(planId: string, ingredientId: string, request: Request = fetch): Promise<MealPlanResult> {
  const response = await request(`/api/meal-plans/${encodeURIComponent(planId)}/recalculate`, jsonPost({ ingredientId, action: "replace" }));
  if (!response.ok) throw await httpError(response, "replace");
  return readPlan(response);
}

/** Scales the whole plan ×0.75 / ×1.3 (US-5.8); amounts, packages and totals are recomputed by the backend. */
export async function resizeMealPlan(planId: string, direction: ResizeDirection, request: Request = fetch): Promise<MealPlanResult> {
  const response = await request(`/api/meal-plans/${encodeURIComponent(planId)}/resize`, jsonPost({ direction }));
  if (!response.ok) throw await httpError(response, "resize");
  return readPlan(response);
}
