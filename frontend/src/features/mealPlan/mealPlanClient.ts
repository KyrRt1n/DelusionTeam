// HTTP client for POST /api/meal-plans and GET /api/meal-plans/:id. The response is validated
// structurally at the boundary; anything unexpected is rejected instead of being rendered.

export type PlanUnit = "g" | "kg" | "ml" | "l" | "pcs";
export type BaseUnit = "g" | "ml" | "pcs";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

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
export type MatchedIngredient = { dishId: string; ingredientId: string; match: PlanMatch | null; replacementOf: string | null };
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
  servings: number;
  dishes: PlanDish[];
  matchedIngredients: MatchedIngredient[];
  shoppingList: { items: ShoppingItem[]; missingIngredientIds: string[]; isComplete: boolean };
  summary: PlanSummaryData;
};

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class MealPlanHttpError extends Error {
  constructor(readonly status: number, readonly code: string | null, operation: "create" | "load") {
    super(`Unable to ${operation} the meal plan (${status}${code ? ` ${code}` : ""})`);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string" && value.length > 0;
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const UNITS: readonly string[] = ["g", "kg", "ml", "l", "pcs"];
const BASE_UNITS: readonly string[] = ["g", "ml", "pcs"];
const SLOTS: readonly string[] = ["breakfast", "lunch", "dinner", "snack"];
const isOneOf = (options: readonly string[]) => (value: unknown): value is string => typeof value === "string" && options.includes(value);
const isArrayOf = <T>(value: unknown, guard: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.every(guard);

function isShoppingItem(value: unknown): value is ShoppingItem {
  return isRecord(value)
    && isString(value["providerProductId"]) && isString(value["name"])
    && ["packageSize", "quantity", "price", "lineTotal", "requiredAmount", "purchasedAmount", "leftoverAmount"].every((key) => isNumber(value[key]))
    && isOneOf(UNITS)(value["packageUnit"]) && isOneOf(BASE_UNITS)(value["baseUnit"])
    && isArrayOf(value["ingredientIds"], isString)
    && (value["replacementOf"] === null || isString(value["replacementOf"]));
}

function isDish(value: unknown): value is PlanDish {
  return isRecord(value)
    && isString(value["dishId"]) && isString(value["title"]) && isOneOf(SLOTS)(value["mealSlot"]) && isNumber(value["minutes"])
    && isArrayOf(value["requiredAppliances"], isString) && isArrayOf(value["containsAllergens"], isString)
    && isArrayOf(value["ingredients"], (item): item is PlanIngredient =>
      isRecord(item) && isString(item["ingredientId"]) && isString(item["canonicalName"]) && isNumber(item["amount"])
      && isOneOf(UNITS)(item["unit"]) && typeof item["optional"] === "boolean")
    && isArrayOf(value["steps"], (item): item is { order: number; instruction: string } =>
      isRecord(item) && isNumber(item["order"]) && isString(item["instruction"]));
}

function isMatchedIngredient(value: unknown): value is MatchedIngredient {
  return isRecord(value) && isString(value["dishId"]) && isString(value["ingredientId"])
    && (value["replacementOf"] === null || isString(value["replacementOf"]))
    && (value["match"] === null || (isRecord(value["match"]) && isString(value["match"]["name"]) && isNumber(value["match"]["quantity"])));
}

export function isMealPlanResult(value: unknown): value is MealPlanResult {
  if (!isRecord(value)) return false;
  const list = value["shoppingList"];
  const summary = value["summary"];
  return isString(value["mealPlanId"]) && (value["status"] === "ready" || value["status"] === "over_budget")
    && isString(value["createdAt"]) && isNumber(value["servings"])
    && isArrayOf(value["dishes"], isDish) && isArrayOf(value["matchedIngredients"], isMatchedIngredient)
    && isRecord(list) && isArrayOf(list["items"], isShoppingItem) && isArrayOf(list["missingIngredientIds"], isString)
    && typeof list["isComplete"] === "boolean"
    && isRecord(summary) && isNumber(summary["totalPrice"]) && isNumber(summary["budget"])
    && typeof summary["isOverBudget"] === "boolean" && isNumber(summary["overBudgetBy"]);
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    return isRecord(body) && isRecord(body["error"]) && typeof body["error"]["code"] === "string" ? body["error"]["code"] : null;
  } catch {
    return null;
  }
}

async function readPlan(response: Response): Promise<MealPlanResult> {
  const value: unknown = await response.json();
  if (!isMealPlanResult(value)) throw new Error("Invalid meal plan response");
  return value;
}

export async function createMealPlan(branchId: string, request: Request = fetch): Promise<MealPlanResult> {
  const response = await request("/api/meal-plans", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId }),
  });
  if (!response.ok) throw new MealPlanHttpError(response.status, await errorCode(response), "create");
  return readPlan(response);
}

/** Resolves to null when the plan does not exist (or belongs to someone else). */
export async function getMealPlan(id: string, request: Request = fetch): Promise<MealPlanResult | null> {
  const response = await request(`/api/meal-plans/${encodeURIComponent(id)}`, { credentials: "include" });
  if (response.status === 404) return null;
  if (!response.ok) throw new MealPlanHttpError(response.status, await errorCode(response), "load");
  return readPlan(response);
}
