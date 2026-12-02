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
  source?: "template" | "codex";
  title: string;
  mealSlot: MealSlot;
  requiredAppliances: string[];
  minutes: number;
  ingredients: PlanIngredient[];
  steps: Array<{ order: number; instruction: string }>;
  containsAllergens: string[];
  nutrition: NutritionTotals;
  /** original recipe the dish is based on; null/absent for Cooksi's own recipes */
  attribution?: { name: string; url: string } | null;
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
  /** https photo from the store; absent or null for older plans and the demo catalog */
  imageUrl?: string | null;
};
export type PlanSummaryData = { totalPrice: number; budget: number; isOverBudget: boolean; overBudgetBy: number };
const GENERATION_FAILURES = ["cli_failed", "draft_rejected", "plan_ineligible", "duplicates"] as const;
export type PlanGeneration =
  | { status: "completed"; attempts: 1 | 2 }
  | { status: "fallback"; attempts: 1 | 2; reason: (typeof GENERATION_FAILURES)[number] };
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
  generation?: PlanGeneration;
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
type Operation = "create" | "load" | "list" | "replace" | "resize" | "delete" | "load product of" | "load alternatives of" | "replace dish of" | "confirm cart of";

/** Current store data of one plan product at the plan's branch (photo, price, stock). */
export type ProductCard = {
  providerProductId: string;
  name: string;
  imageUrl: string | null;
  productUrl: string | null;
  packageSize: number;
  packageUnit: PlanUnit;
  price: number;
  oldPrice: number | null;
  inStock: boolean;
  stock: { amount: number; unit: "pcs" | "kg" } | null;
  nutritionPer100g: NutritionInfo | null;
  composition: string | null;
  branch: { branchId: string; displayName: string | null };
  catalog: CatalogInfo;
  checkedAt: string;
};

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
    && isNullableString(value["replacementOf"])
    && (value["imageUrl"] === undefined || isHttpsUrlOrNull(value["imageUrl"]));
}

function isDish(value: unknown): value is PlanDish {
  return isRecord(value)
    && (value["source"] === undefined || value["source"] === "template" || value["source"] === "codex")
    && isString(value["dishId"]) && isString(value["title"]) && isOneOf(SLOTS)(value["mealSlot"]) && isPositive(value["minutes"])
    && isArrayOf(value["requiredAppliances"], isString) && isArrayOf(value["containsAllergens"], isString)
    && isArrayOf(value["ingredients"], (item): item is PlanIngredient =>
      isRecord(item) && isString(item["ingredientId"]) && isString(item["canonicalName"]) && isPositive(item["amount"])
      && isOneOf(UNITS)(item["unit"]) && typeof item["optional"] === "boolean")
    && isArrayOf(value["steps"], (item): item is { order: number; instruction: string } =>
      isRecord(item) && isNumber(item["order"]) && isString(item["instruction"]))
    && isNutritionTotals(value["nutrition"])
    && isRecipeAttribution(value["attribution"]);
}

function isRecipeAttribution(value: unknown): boolean {
  if (value === undefined || value === null) return true;
  return isRecord(value) && isString(value["name"]) && value["url"] !== null && isHttpsUrlOrNull(value["url"]);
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

function isGeneration(value: unknown): value is PlanGeneration {
  return isRecord(value) && (value["attempts"] === 1 || value["attempts"] === 2)
    && (value["status"] === "completed" || (value["status"] === "fallback" && isOneOf(GENERATION_FAILURES)(value["reason"])));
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
    && (value["generation"] === undefined || isGeneration(value["generation"]))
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

/** Only https links are rendered: a photo or shop link from the store is data, never trusted markup. */
const isHttpsUrlOrNull = (value: unknown): value is string | null => {
  if (value === null) return true;
  if (!isString(value)) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

export function isProductCard(value: unknown): value is ProductCard {
  if (!isRecord(value)) return false;
  const stock = value["stock"];
  const branch = value["branch"];
  return isString(value["providerProductId"]) && isString(value["name"])
    && isHttpsUrlOrNull(value["imageUrl"]) && isHttpsUrlOrNull(value["productUrl"])
    && isPositive(value["packageSize"]) && isOneOf(UNITS)(value["packageUnit"])
    && isNonNegative(value["price"]) && (value["oldPrice"] === null || isNonNegative(value["oldPrice"]))
    && typeof value["inStock"] === "boolean"
    && (stock === null || (isRecord(stock) && isNonNegative(stock["amount"]) && (stock["unit"] === "pcs" || stock["unit"] === "kg")))
    && (value["nutritionPer100g"] === null || isNutritionInfo(value["nutritionPer100g"]))
    && isNullableString(value["composition"])
    && isRecord(branch) && isString(branch["branchId"]) && isNullableString(branch["displayName"])
    && isCatalog(value["catalog"]) && isDate(value["checkedAt"]);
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

/** Real progress of plan creation, streamed by the backend (see createMealPlan). */
export type PlanningProgress = { stage: "dishes" | "products" | "basket"; checkedVariants: number };
const PLANNING_STAGES: ReadonlyArray<PlanningProgress["stage"]> = ["dishes", "products", "basket"];

function isPlanningProgress(value: unknown): value is PlanningProgress {
  return isRecord(value) && PLANNING_STAGES.includes(value["stage"] as PlanningProgress["stage"])
    && typeof value["checkedVariants"] === "number" && Number.isInteger(value["checkedVariants"]) && value["checkedVariants"] >= 0;
}

/** Splits Server-Sent Events text into complete events; the unfinished tail is returned as `rest`. */
export function parseServerEvents(text: string): { events: Array<{ event: string; data: string }>; rest: string } {
  const chunks = text.replace(/\r\n?/g, "\n").split("\n\n");
  const rest = chunks.pop() ?? "";
  const events = chunks.flatMap((chunk) => {
    let event = "message";
    const data: string[] = [];
    for (const line of chunk.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
    }
    return data.length > 0 ? [{ event, data: data.join("\n") }] : [];
  });
  return { events, rest };
}

async function readPlanStream(response: Response, onProgress?: (progress: PlanningProgress) => void): Promise<MealPlanResult> {
  if (!response.body) throw new Error("Invalid meal plan response");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() + "\n\n" : decoder.decode(value, { stream: true });
    const parsed = parseServerEvents(buffer);
    buffer = parsed.rest;
    for (const { event, data } of parsed.events) {
      const payload: unknown = JSON.parse(data);
      if (event === "progress") {
        if (isPlanningProgress(payload)) onProgress?.(payload);
      } else if (event === "plan") {
        void reader.cancel().catch(() => undefined);
        if (!isMealPlanResult(payload)) throw new Error("Invalid meal plan response");
        return payload;
      } else if (event === "error") {
        void reader.cancel().catch(() => undefined);
        const status = isRecord(payload) && isNumber(payload["status"]) ? payload["status"] : 500;
        const error = isRecord(payload) && isRecord(payload["error"]) ? payload["error"] : null;
        const code = error && typeof error["code"] === "string" ? error["code"] : null;
        const details = error && isRecord(error["details"]) ? error["details"] : null;
        throw new MealPlanHttpError(status, code, "create", details);
      }
    }
    if (done) throw new Error("Invalid meal plan response");
  }
}

/**
 * Asks for an event stream so the planning screen shows real progress; a plain JSON answer (201) is read
 * the same way as before, so the client works with either.
 */
export async function createMealPlan(
  branchId: string, request: Request = fetch, onProgress?: (progress: PlanningProgress) => void,
): Promise<MealPlanResult> {
  const init = jsonPost({ branchId });
  const response = await request("/api/meal-plans", {
    ...init, headers: { ...(init.headers as Record<string, string>), Accept: "text/event-stream, application/json" },
  });
  if (!response.ok) throw await httpError(response, "create");
  if ((response.headers.get("content-type") ?? "").includes("text/event-stream")) return readPlanStream(response, onProgress);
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

/** US-5.1: a ready recipe that could take a dish's place, with its whole-package cost at the plan's store. */
export type DishAlternative = {
  recipeId: string;
  title: string;
  mealSlot: MealSlot;
  minutes: number;
  requiredAppliances: string[];
  estimatedCost: number;
  attribution: { name: string; url: string } | null;
};

const MEAL_SLOTS: readonly MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export function isDishAlternative(value: unknown): value is DishAlternative {
  if (!isRecord(value)) return false;
  const attribution = value["attribution"];
  return isString(value["recipeId"]) && isString(value["title"])
    && MEAL_SLOTS.includes(value["mealSlot"] as MealSlot)
    && isPositive(value["minutes"]) && Array.isArray(value["requiredAppliances"]) && value["requiredAppliances"].every(isString)
    && isNonNegative(value["estimatedCost"])
    && (attribution === null || (isRecord(attribution) && isString(attribution["name"]) && isString(attribution["url"])));
}

export async function getDishAlternatives(planId: string, dishId: string, request: Request = fetch): Promise<DishAlternative[]> {
  const response = await request(
    `/api/meal-plans/${encodeURIComponent(planId)}/dishes/${encodeURIComponent(dishId)}/alternatives`,
    { credentials: "include" },
  );
  if (!response.ok) throw await httpError(response, "load alternatives of");
  const value: unknown = await response.json();
  const alternatives = isRecord(value) ? value["alternatives"] : null;
  if (!Array.isArray(alternatives) || !alternatives.every(isDishAlternative)) throw new MealPlanHttpError(response.status, "INVALID_RESPONSE", "load alternatives of");
  return alternatives;
}

export async function replaceDish(planId: string, dishId: string, recipeId: string, request: Request = fetch): Promise<MealPlanResult> {
  const response = await request(
    `/api/meal-plans/${encodeURIComponent(planId)}/dishes/${encodeURIComponent(dishId)}/replace`,
    jsonPost({ recipeId }),
  );
  if (!response.ok) throw await httpError(response, "replace dish of");
  return readPlan(response);
}

/** Result of a Safe-Write cart confirmation (docs/API_CONTRACTS.md, CartResultSchema). */
export type CartResult = {
  cartId: string;
  items: Array<{ providerProductId: string; quantity: number; priceAtConfirmation: number }>;
  totalPrice: number;
  warnings: string[];
  confirmedAt: string;
};

export function isCartResult(value: unknown): value is CartResult {
  if (!isRecord(value)) return false;
  const items = value["items"];
  const warnings = value["warnings"];
  return isString(value["cartId"]) && isNonNegative(value["totalPrice"]) && isString(value["confirmedAt"])
    && Array.isArray(warnings) && warnings.every((warning) => typeof warning === "string")
    && Array.isArray(items) && items.every((item) => isRecord(item) && isString(item["providerProductId"])
      && Number.isInteger(item["quantity"]) && isPositive(item["quantity"]) && isNonNegative(item["priceAtConfirmation"]));
}

/**
 * Safe-Write: the only call that writes to a store cart. `confirmed` is the literal `true` and has no default;
 * call it only from the confirmation the user ticked on the review screen.
 */
export async function confirmCart(planId: string, confirmed: true, request: Request = fetch): Promise<CartResult> {
  const response = await request(`/api/meal-plans/${encodeURIComponent(planId)}/cart/confirm`, jsonPost({ confirmed }));
  if (!response.ok) throw await httpError(response, "confirm cart of");
  const value: unknown = await response.json();
  if (!isCartResult(value)) throw new MealPlanHttpError(response.status, "INVALID_RESPONSE", "confirm cart of");
  return value;
}

/** Deletes the user's own saved plan; a plan that is already gone counts as deleted. */
export async function deleteMealPlan(planId: string, request: Request = fetch): Promise<void> {
  const response = await request(`/api/meal-plans/${encodeURIComponent(planId)}`, { method: "DELETE", credentials: "include" });
  if (response.ok || response.status === 404) return;
  throw await httpError(response, "delete");
}

/** Live photo, price and stock of one plan product in the plan's store (product card). */
export async function getProductCard(planId: string, providerProductId: string, request: Request = fetch): Promise<ProductCard> {
  const response = await request(
    `/api/meal-plans/${encodeURIComponent(planId)}/products/${encodeURIComponent(providerProductId)}`,
    { credentials: "include" },
  );
  if (!response.ok) throw await httpError(response, "load product of");
  const value: unknown = await response.json();
  if (!isProductCard(value)) throw new Error("Invalid product card response");
  return value;
}
