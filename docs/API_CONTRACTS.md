# API_CONTRACTS.md — Cooksi Data Contracts

The single source of truth for the shape of data exchanged between the
frontend, backend, LLM, and `StoreCatalogPort`. Zod schemas are what actually
validates the system's boundaries at runtime; TypeScript types are derived from
them via `z.infer` so the schema and the type can never drift apart. Any change
here is a change to a public contract (see `AGENTS.md`, section 1.2: requires
explicit permission to modify).

Conventions:
- All monetary amounts are numbers in hryvnia (`number`, not a string), with
  kopeck-level precision; rounding — `Math.round(value * 100) / 100` —
  happens only in domain code.
- All dates/times are ISO-8601 UTC strings.
- `null` means "deliberately unknown"; a missing field is a contract violation.
- Units of measure are restricted to the `Unit` set; free text is forbidden.

## 1. UserProfile

```ts
import { z } from "zod";

export const SexSchema = z.enum(["male", "female", "unspecified"]);

export const ActivityLevelSchema = z.enum([
  "sedentary",       // sedentary lifestyle, minimal movement, coefficient 1.2
  "light",           // light activity 1-3 times/week, coefficient 1.375
  "moderate",        // moderate activity 3-5 times/week, coefficient 1.55
  "high",            // high activity 6-7 times/week, coefficient 1.725
  "very_high",       // physical labor + training, coefficient 1.9
]);

export const GoalSchema = z.enum([
  "lose_weight",     // 15-20% deficit from TDEE
  "maintain",        // no modifier
  "gain_muscle",     // 10-15% surplus over TDEE
]);

export const ApplianceSchema = z.enum([
  "stove",
  "oven",
  "microwave",
  "slow_cooker",
  "air_fryer",
  "kettle",
  "blender",
  "fridge",
]);

export const AllergenSchema = z.enum([
  "peanuts",
  "tree_nuts",
  "lactose",
  "gluten",
  "seafood",
  "eggs",
  "soy",
]);

export const UnitSchema = z.enum(["g", "kg", "ml", "l", "pcs"]);
export type Unit = z.infer<typeof UnitSchema>;

export const UserProfileSchema = z.object({
  userId: z.string().uuid(),

  // Anthropometrics — optional for "quick mode" (in that case the demo
  // profile is used: male, 25, 180cm, 73kg, activity=moderate, maintain).
  // If the user has entered at least one of the fields below, all of them
  // are required to recompute TDEE — a partial entry is rejected at the
  // API route level.
  sex: SexSchema,
  ageYears: z.number().int().min(14).max(100),
  heightCm: z.number().min(100).max(250),
  weightKg: z.number().min(30).max(300),
  targetWeightKg: z.number().min(30).max(300).nullable(),
  activityLevel: ActivityLevelSchema,
  goal: GoalSchema,

  // Manual macro override — if set, DailyNutritionTarget uses these values
  // directly and does NOT recompute them from anthropometrics (see
  // docs/COOKBOOK_CONSTRAINTS.md, section 1.6, "Manual Override").
  manualOverride: z
    .object({
      kcal: z.number().min(800).max(6000),
      proteinG: z.number().min(0).max(500),
      fatG: z.number().min(0).max(400),
      carbsG: z.number().min(0).max(900),
    })
    .nullable(),

  isDemoProfile: z.boolean(), // true = the training demo profile is used, not user input

  // Kitchen and budget context
  appliances: z.array(ApplianceSchema).min(1),
  budgetPerDay: z.number().positive().max(100000), // hryvnia
  budgetLevel: z.enum(["economy", "balanced", "premium"]).nullable(),
  servings: z.number().int().min(1).max(12),
  maxCookingMinutes: z.number().int().min(5).max(240),

  // Constraints
  allergens: z.array(AllergenSchema),

  goalFreeText: z.string().max(280).nullable(), // free-text goal, in addition to GoalSchema

  updatedAt: z.string().datetime(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;
```

## 2. DailyNutritionTarget

```ts
export const NutritionSourceSchema = z.enum([
  "product",            // taken from a specific product's card
  "reference_estimate", // taken from a local reference table, flagged as an estimate
  "unknown",            // no data available; the value is absent, not invented
]);
export type NutritionSource = z.infer<typeof NutritionSourceSchema>;

export const DailyNutritionTargetSchema = z.object({
  userId: z.string().uuid(),

  bmrKcal: z.number().positive(),      // basal metabolic rate, Mifflin–St Jeor formula
  tdeeKcal: z.number().positive(),     // bmrKcal * activity coefficient
  targetKcal: z.number().positive(),   // tdeeKcal with the goal modifier applied

  targetProteinG: z.number().nonnegative(),
  targetFatG: z.number().nonnegative(),
  targetCarbsG: z.number().nonnegative(),

  toleranceRatio: z.literal(0.05), // allowed corridor of ±5% when generating a menu

  isManualOverride: z.boolean(),   // true if values come from UserProfile.manualOverride
  computedAt: z.string().datetime(),
});

export type DailyNutritionTarget = z.infer<typeof DailyNutritionTargetSchema>;
```

## 3. Recipe / Dish

```ts
export const RecipeIngredientSchema = z.object({
  ingredientId: z.string().min(1), // local id within the plan, not providerProductId
  canonicalName: z.string().min(1).max(120), // normalized name, e.g. "chicken breast"
  amount: z.number().positive(),
  unit: UnitSchema,
  optional: z.boolean().default(false),
});
export type RecipeIngredient = z.infer<typeof RecipeIngredientSchema>;

export const RecipeStepSchema = z.object({
  order: z.number().int().positive(),
  instruction: z.string().min(1).max(400),
});

export const DishSchema = z.object({
  dishId: z.string().min(1),
  title: z.string().min(1).max(120),
  mealSlot: z.enum(["breakfast", "lunch", "dinner", "snack"]),

  requiredAppliances: z.array(ApplianceSchema).min(1),
  minutes: z.number().int().min(1).max(240),

  ingredients: z.array(RecipeIngredientSchema).min(1).max(20),
  steps: z.array(RecipeStepSchema).min(1).max(20),

  // The LLM's estimate BEFORE matching against real products — only for the
  // model's internal planning; never shown to the user as fact and never
  // used as the source of final price/macros in the server response.
  draftKcalEstimate: z.number().nonnegative().nullable(),
  draftProteinEstimate: z.number().nonnegative().nullable(),

  containsAllergens: z.array(AllergenSchema), // declared by the model — re-verified by the validator
});
export type Dish = z.infer<typeof DishSchema>;

// What the LLM actually returns (before validation and product matching)
export const MealPlanDraftSchema = z.object({
  schemaVersion: z.literal("1.0"),
  promptVersion: z.string().min(1),
  dishes: z.array(DishSchema).min(2).max(3),
});
export type MealPlanDraft = z.infer<typeof MealPlanDraftSchema>;
```

## 4. SilpoProduct & Basket Contracts

```ts
export const ProductMatchSchema = z.object({
  ingredientId: z.string().min(1),
  providerProductId: z.string().min(1),
  name: z.string().min(1).max(200),
  packageSize: z.number().positive(),
  packageUnit: UnitSchema,
  quantity: z.number().int().positive(), // number of packages needed to cover the recipe
  price: z.number().nonnegative(),       // price per single package, hryvnia
  inStock: z.boolean(),
  checkedAt: z.string().datetime(),
});
export type ProductMatch = z.infer<typeof ProductMatchSchema>;

export const NutritionInfoSchema = z.object({
  kcal: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
});

export const ProductNutritionSchema = z.object({
  source: NutritionSourceSchema,
  perServing: NutritionInfoSchema.nullable(), // null if source === "unknown"
});
export type ProductNutrition = z.infer<typeof ProductNutritionSchema>;

export const AllergenRiskStatusSchema = z.enum(["none_detected", "warning"]);

export const AllergenWarningReasonSchema = z.enum([
  "product_not_matched",
  "composition_missing",
  "possible_trace",
  "composition_unrecognized",
]);

// Relative to the allergens selected in UserProfile. This is an automated check,
// not a guarantee that the product is allergen-free. A direct detected conflict is
// handled internally through repair and never appears in a ready plan.
export const AllergenRiskSchema = z.object({
  status: AllergenRiskStatusSchema,
  relevantAllergens: z.array(AllergenSchema),
  warningReasons: z.array(AllergenWarningReasonSchema),
});
export type AllergenRisk = z.infer<typeof AllergenRiskSchema>;

// BLOCKED: cross-field invariants (for example, warningReasons being non-empty
// for status="warning") require the decision recorded in
// docs/planning-validation-decisions.md, item 4, before implementation.

export const MatchedIngredientSchema = z.object({
  dishId: z.string().min(1),
  ingredientId: z.string().min(1),
  match: ProductMatchSchema.nullable(), // null if no product was found at all
  replacementOf: z.string().nullable(), // providerProductId of the original product, if this is a substitution
  nutrition: ProductNutritionSchema,
  allergenRisk: AllergenRiskSchema,
});
export type MatchedIngredient = z.infer<typeof MatchedIngredientSchema>;

export const BasketSummarySchema = z.object({
  totalPrice: z.number().nonnegative(),   // Σ price * quantity, computed by code
  budget: z.number().positive(),
  isOverBudget: z.boolean(),
  overBudgetBy: z.number().nonnegative(), // 0 if isOverBudget === false
});
export type BasketSummary = z.infer<typeof BasketSummarySchema>;

// The confirmation screen ("Review / Confirm Basket") — what the user sees
// BEFORE anything is written to the real Silpo cart.
export const BasketReviewSchema = z.object({
  mealPlanId: z.string().uuid(),
  branchId: z.string().min(1),
  items: z.array(MatchedIngredientSchema).min(1),
  summary: BasketSummarySchema,
  dailyNutritionTotals: z.object({
    kcal: NutritionSourceSchema.nullable(), // the weakest source among all items
    values: NutritionInfoSchema,
  }),
});
export type BasketReview = z.infer<typeof BasketReviewSchema>;

// Request to confirm the Safe-Write — the only way to initiate a write to the
// real cart. `confirmed` has no default value anywhere in the code.
export const ConfirmCartRequestSchema = z.object({
  confirmed: z.literal(true),
});
export type ConfirmCartRequest = z.infer<typeof ConfirmCartRequestSchema>;

export const CartResultSchema = z.object({
  cartId: z.string().min(1),
  items: z.array(
    z.object({
      providerProductId: z.string().min(1),
      quantity: z.number().int().positive(),
      priceAtConfirmation: z.number().nonnegative(),
    }),
  ),
  totalPrice: z.number().nonnegative(), // actual total after re-reading the cart
  warnings: z.array(z.string()),
  confirmedAt: z.string().datetime(),
});
export type CartResult = z.infer<typeof CartResultSchema>;
```

## 5. API response wrappers and plan statuses

```ts
export const MealPlanStatusSchema = z.enum([
  "draft_generating",
  "draft_ready",
  "validating",
  "matching_products",
  "ready",
  "over_budget",
  "cart_confirmed",
  "failed",
]);

export const MealPlanResultSchema = z.object({
  mealPlanId: z.string().uuid(),
  status: MealPlanStatusSchema,
  dishes: z.array(DishSchema),
  matchedIngredients: z.array(MatchedIngredientSchema),
  summary: BasketSummarySchema,
  dailyNutritionTarget: DailyNutritionTargetSchema,
  isDemoProfile: z.boolean(),
  createdAt: z.string().datetime(),
});
export type MealPlanResult = z.infer<typeof MealPlanResultSchema>;

// BLOCKED: the required fields for intermediate/failed statuses and whether an
// exhausted validation flow returns this schema or ApiErrorSchema are unresolved;
// see docs/planning-validation-decisions.md, item 6.

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.enum([
      "VALIDATION_FAILED",
      "PROVIDER_UNAVAILABLE",
      "RATE_LIMITED",
      "PRODUCT_NOT_FOUND",
      "PROFILE_NOT_FOUND",
      "MEAL_PLAN_NOT_FOUND",
      "NO_MATCHING_DISHES",
      "OVER_BUDGET_UNRESOLVABLE",
      "AUTH_EXPIRED",
      "INTERNAL_ERROR",
    ]),
    message: z.string(),
    details: z.record(z.unknown()).optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
```

### 5.1. Simplified `MealPlanResult` (first working scenario, Practical 5)

`POST /api/meal-plans` (`201`) and `GET /api/meal-plans/:id` (`200`) return a **simplified**
`MealPlanResult`, implemented in `backend/src/http/schemas/mealPlans.ts`. Differences from §5:

- **Omitted fields:** `dailyNutritionTarget`, `isDemoProfile`, `dishes[].draftKcalEstimate`,
  `dishes[].draftProteinEstimate`. `dishes[].containsAllergens` comes from the recipe template.
- **Recipe attribution ([ADR-0010](adr/0010-curated-recipes-from-trusted-sites.md)):** `dishes[].attribution =
  { name, url } | null` — the original recipe (https page of a trusted recipe site) a template is based
  on; `null` for Cooksi's own recipes and for plans saved before sources were stored.
- **Nutrition (US-5.4):** `matchedIngredients[].nutrition = { source, perServing | null }` from product
  data only (per 100 g/ml × amount ÷ servings; pieces have no weight → `unknown`); `dishes[].nutrition` and
  top-level `nutrition` = `{ perServing, total, isComplete, source, unknownIngredientIds }` — sums cover
  known ingredients only and `isComplete:false` marks the rest; unknown values are never zeros.
- **Allergen risk (US-5.5):** `matchedIngredients[].allergenRisk` (§5 shape) against `allergens`, the
  snapshot of the user's allergens at planning time. A product that names a selected allergen is never
  matched or offered as a replacement; traces/missing composition give `warning`.
- **Plan context:** `updatedAt`, `branchId` (null for older plans), `catalog: { provider: "mock"|"silpo",
  isDemoData }`, `portion: { scale, canMakeSmaller, canMakeLarger }` (US-5.8).
- **Creation progress (SSE):** `POST /api/meal-plans` with `Accept: text/event-stream` performs the same
  creation but answers `200 text/event-stream`: zero or more `event: progress` with
  `data: { stage: "dishes"|"products"|"basket", checkedVariants: number }` (stages only move forward;
  `checkedVariants` counts priced menus), then exactly one terminal event — `event: plan` with the
  `MealPlanResult` the `201` answer would carry, or `event: error` with `{ status, error }` (`status` is the
  HTTP status of the JSON answer, `error` is `ApiErrorSchema.error`). Checks before planning (session, body,
  profile, branch) still answer as plain JSON with their HTTP status. Without that header nothing changes.
- **List (US-5.7):** `GET /api/meal-plans` returns `MealPlanListItem[]` = `{ mealPlanId, status, createdAt,
  updatedAt, budget, totalPrice, servings, portionScale, branchId, catalog, dishTitles }`.
- **Added `servings`.**
- **Recipe provenance:** `dishes[].source` is `"template"` for a ready recipe (including confirmed
  library recipes and legacy snapshots) or `"codex"` for a recipe generated for this run.
  After a Codex attempt, optional `generation` is either `{ status: "completed", attempts: 1 | 2 }`
  or `{ status: "fallback", attempts: 1 | 2, reason: "cli_failed" | "draft_rejected" | "plan_ineligible" | "duplicates" }`.
  The same metadata is returned when reopening the plan or changing its portions/products.
- **Added `shoppingList`** — the aggregated purchase: ingredients that share a product are merged and
  `quantity = ceil(Σ need / packageSize)`. `items[]` carry `price`, `quantity`, `lineTotal`, `baseUnit`
  (`g | ml | pcs`), `requiredAmount`, `purchasedAmount`, `leftoverAmount` (≥ 0), `ingredientIds`,
  `replacementOf`, `imageUrl` (https photo saved at planning time; `null` for the mock catalog and older plans); `missingIngredientIds` lists ingredients without a product; `isComplete` is `false`
  when any is missing (then `summary.totalPrice` is not a full receipt).
- `summary.totalPrice = Σ shoppingList.items[].lineTotal`; `matchedIngredients[].match.quantity` is the
  per-ingredient package count and is informational. `isOverBudget = totalPrice > budget`; the budget is
  `UserProfile.budgetPerDay`. Menu creation tries one cheaper replacement for an over-budget candidate.
  Created menus have all required products and stay within budget. Older plans and subsequent
  portion or product changes can still produce `over_budget`.
- Statuses produced: `ready`, `over_budget`. `inStock` is always `true` (out-of-stock products are never matched).
- Branch ids of the mock catalog: `vasylkivska`, `antonovycha`.
- **Creation:** the request remains `{ branchId }`. If two ready dishes fit together, Cooksi returns them.
  Otherwise, with the mock catalog it requests the missing number of dishes from the host-local Codex CLI.
  One retry can replace only duplicates. If generation fails and a ready dish fits, Cooksi returns
  that dish with `generation.status = "fallback"`. If no ready dish fits, Cooksi returns
  `422 NO_MATCHING_DISHES`. The linked Silpo catalog uses ready recipes and live product validation.
- **`422 NO_MATCHING_DISHES` advice (US-4.4):** `error.details.suggestions` is an array (possibly empty, at
  most 3, most recipes first) of single condition changes that the deterministic `ConstraintValidator`
  confirms would admit recipes: `{kind:"increase_time", maxCookingMinutes, recipeCount}`,
  `{kind:"add_appliances", appliances: Appliance[], recipeCount}`, `{kind:"remove_exclusion", exclusion,
  recipeCount}`, or `{kind:"change_store", recipeCount}` when recipes already fit the conditions but the
  store lacks products. Allergens are never suggested for relaxing. The frontend drops unknown kinds.
- Errors of this endpoint use the single format also for unhandled failures (`500 INTERNAL_ERROR`, fixed
  message, details only in the server log) and for malformed JSON (`400 VALIDATION_FAILED`, `415`).

### 5.1a. Another dish (US-5.1)

- **`GET /api/meal-plans/:id/dishes/:dishId/alternatives`** → `200 { alternatives: DishAlternative[] }`, at
  most 3: ready recipes that pass the user's CURRENT conditions widened with the plan's allergen and
  exclusion snapshot, are not already in the plan (same meal slot first, then least recently used), and
  whose required products exist at the plan's store. Each is matched before it is offered.

  ```ts
  const DishAlternativeSchema = z.object({
    recipeId: z.string().min(1),
    title: z.string().min(1),
    mealSlot: MealSlotSchema,
    minutes: z.number().int().positive(),
    requiredAppliances: z.array(z.string()),
    estimatedCost: z.number().nonnegative(), // whole packages for this dish alone, computed by code
    attribution: z.object({ name: z.string(), url: z.string().url() }).nullable(),
  }).strict();
  ```
- **`POST /api/meal-plans/:id/dishes/:dishId/replace`** `{ recipeId }` (strict) → `200 MealPlanResult`. The
  recipe is checked again; its products are matched at the plan's store with the plan's portion scale; the
  old dish and its lines are removed; the shopping list, totals and `status` are recomputed and stored
  with optimistic concurrency. A recipe that no longer fits → `422 NO_MATCHING_DISHES` with
  `details.recipeId`, plan unchanged. Unknown dish → `400 VALIDATION_FAILED` `details.field: "dishId"`.

### 5.2. Product card and plan deletion

- **`GET /api/meal-plans/:id/products/:productId`** → `200 ProductCard`: current store data of a product
  of the plan, read from the plan's catalog at the plan's branch (`productId` = `providerProductId`,
  URL-encoded). `ProductCard = { providerProductId, name, imageUrl: https | null, productUrl: https | null,
  packageSize, packageUnit, price, oldPrice | null, inStock, stock: { amount, unit: "pcs" | "kg" } | null,
  nutritionPer100g | null, composition | null, branch: { branchId, displayName | null }, catalog, checkedAt }`.
  `price`/`oldPrice` are per package (weighted goods: per step). `imageUrl` only from `images.silpo.ua`,
  `productUrl` only from `silpo.ua`; the mock catalog returns `null` for photo, link, discount and stock.
  A product the branch no longer offers is returned from the stored plan with `inStock:false`, `stock:null`.
  Errors: `401 AUTH_EXPIRED`, `404 MEAL_PLAN_NOT_FOUND` (missing/foreign plan), `404 PRODUCT_NOT_FOUND`
  (product is not part of the plan), `424 PROVIDER_UNAVAILABLE` (also when the plan's catalog is not
  available to the user any more), `429 RATE_LIMITED`.
- **`DELETE /api/meal-plans/:id`** → `204` without a body; meals, ingredients and product matches are
  removed with the plan. Errors: `401 AUTH_EXPIRED`, `404 MEAL_PLAN_NOT_FOUND` (missing, foreign or
  malformed id).

## 6. Reference one-shot JSON example of a successful server response

Response of `GET /api/meal-plans/:id` in `ready` status, demo profile, budget
250 UAH, 2 servings, appliances: stove + microwave, goal: more protein, no
peanuts.

```json
{
  "mealPlanId": "b6a1e2c4-2f1a-4c3e-9a8b-1d2e3f4a5b6c",
  "status": "ready",
  "isDemoProfile": true,
  "createdAt": "2026-09-11T10:15:30.000Z",
  "dailyNutritionTarget": {
    "userId": "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d",
    "bmrKcal": 1735,
    "tdeeKcal": 2689,
    "targetKcal": 2689,
    "targetProteinG": 168,
    "targetFatG": 75,
    "targetCarbsG": 302,
    "toleranceRatio": 0.05,
    "isManualOverride": false,
    "computedAt": "2026-09-11T10:15:12.000Z"
  },
  "dishes": [
    {
      "dishId": "dish-1",
      "title": "Pan-fried chicken breast with buckwheat",
      "mealSlot": "dinner",
      "requiredAppliances": ["stove"],
      "minutes": 25,
      "ingredients": [
        {
          "ingredientId": "ing-1",
          "canonicalName": "chicken breast",
          "amount": 400,
          "unit": "g",
          "optional": false
        },
        {
          "ingredientId": "ing-2",
          "canonicalName": "buckwheat groats",
          "amount": 200,
          "unit": "g",
          "optional": false
        },
        {
          "ingredientId": "ing-3",
          "canonicalName": "sunflower oil",
          "amount": 20,
          "unit": "ml",
          "optional": false
        }
      ],
      "steps": [
        { "order": 1, "instruction": "Cut the breast into pieces, pan-fry in oil until cooked through." },
        { "order": 2, "instruction": "Cook the buckwheat separately according to the package instructions." },
        { "order": 3, "instruction": "Combine or serve the buckwheat with the chicken, season to taste." }
      ],
      "draftKcalEstimate": 890,
      "draftProteinEstimate": 78,
      "containsAllergens": []
    },
    {
      "dishId": "dish-2",
      "title": "Microwave cottage cheese bake with yogurt",
      "mealSlot": "breakfast",
      "requiredAppliances": ["microwave"],
      "minutes": 10,
      "ingredients": [
        {
          "ingredientId": "ing-4",
          "canonicalName": "cottage cheese",
          "amount": 300,
          "unit": "g",
          "optional": false
        },
        {
          "ingredientId": "ing-5",
          "canonicalName": "chicken egg",
          "amount": 2,
          "unit": "pcs",
          "optional": false
        },
        {
          "ingredientId": "ing-6",
          "canonicalName": "plain yogurt",
          "amount": 150,
          "unit": "g",
          "optional": true
        }
      ],
      "steps": [
        { "order": 1, "instruction": "Mix the cottage cheese with the eggs until smooth." },
        { "order": 2, "instruction": "Microwave on high for 4-5 minutes." },
        { "order": 3, "instruction": "Serve with yogurt if desired." }
      ],
      "draftKcalEstimate": 540,
      "draftProteinEstimate": 62,
      "containsAllergens": ["eggs", "lactose"]
    }
  ],
  "matchedIngredients": [
    {
      "dishId": "dish-1",
      "ingredientId": "ing-1",
      "match": {
        "ingredientId": "ing-1",
        "providerProductId": "silpo-40021988",
        "name": "Chilled chicken fillet, 1 kg",
        "packageSize": 1,
        "packageUnit": "kg",
        "quantity": 1,
        "price": 189.9,
        "inStock": true,
        "checkedAt": "2026-09-11T10:15:20.000Z"
      },
      "replacementOf": null,
      "nutrition": {
        "source": "product",
        "perServing": { "kcal": 660, "proteinG": 124, "fatG": 14.8, "carbsG": 0 }
      },
      "allergenRisk": {
        "status": "none_detected",
        "relevantAllergens": [],
        "warningReasons": []
      }
    },
    {
      "dishId": "dish-1",
      "ingredientId": "ing-2",
      "match": {
        "ingredientId": "ing-2",
        "providerProductId": "silpo-40018231",
        "name": "Buckwheat groats, 800 g",
        "packageSize": 800,
        "packageUnit": "g",
        "quantity": 1,
        "price": 54.5,
        "inStock": true,
        "checkedAt": "2026-09-11T10:15:21.000Z"
      },
      "replacementOf": null,
      "nutrition": {
        "source": "product",
        "perServing": { "kcal": 660, "proteinG": 24.6, "fatG": 6.6, "carbsG": 134 }
      },
      "allergenRisk": {
        "status": "none_detected",
        "relevantAllergens": [],
        "warningReasons": []
      }
    },
    {
      "dishId": "dish-1",
      "ingredientId": "ing-3",
      "match": null,
      "replacementOf": null,
      "nutrition": { "source": "unknown", "perServing": null },
      "allergenRisk": {
        "status": "warning",
        "relevantAllergens": ["peanuts"],
        "warningReasons": ["product_not_matched"]
      }
    },
    {
      "dishId": "dish-2",
      "ingredientId": "ing-4",
      "match": {
        "ingredientId": "ing-4",
        "providerProductId": "silpo-40009911",
        "name": "Cottage cheese 9%, 350 g",
        "packageSize": 350,
        "packageUnit": "g",
        "quantity": 1,
        "price": 79.9,
        "inStock": true,
        "checkedAt": "2026-09-11T10:15:22.000Z"
      },
      "replacementOf": null,
      "nutrition": {
        "source": "product",
        "perServing": { "kcal": 471, "proteinG": 54, "fatG": 27, "carbsG": 9 }
      },
      "allergenRisk": {
        "status": "none_detected",
        "relevantAllergens": [],
        "warningReasons": []
      }
    },
    {
      "dishId": "dish-2",
      "ingredientId": "ing-5",
      "match": {
        "ingredientId": "ing-5",
        "providerProductId": "silpo-40003310",
        "name": "Grade C1 chicken eggs, 10 pcs",
        "packageSize": 10,
        "packageUnit": "pcs",
        "quantity": 1,
        "price": 68.0,
        "inStock": true,
        "checkedAt": "2026-09-11T10:15:23.000Z"
      },
      "replacementOf": null,
      "nutrition": {
        "source": "reference_estimate",
        "perServing": { "kcal": 140, "proteinG": 12.6, "fatG": 9.4, "carbsG": 0.6 }
      },
      "allergenRisk": {
        "status": "none_detected",
        "relevantAllergens": [],
        "warningReasons": []
      }
    },
    {
      "dishId": "dish-2",
      "ingredientId": "ing-6",
      "match": {
        "ingredientId": "ing-6",
        "providerProductId": "silpo-40044501",
        "name": "Plain yogurt 2.5%, 400 g",
        "packageSize": 400,
        "packageUnit": "g",
        "quantity": 1,
        "price": 46.2,
        "inStock": false,
        "checkedAt": "2026-09-11T10:15:24.000Z"
      },
      "replacementOf": "silpo-40044501",
      "nutrition": {
        "source": "product",
        "perServing": { "kcal": 232, "proteinG": 15, "fatG": 6, "carbsG": 22.8 }
      },
      "allergenRisk": {
        "status": "none_detected",
        "relevantAllergens": [],
        "warningReasons": []
      }
    }
  ],
  "summary": {
    "totalPrice": 438.5,
    "budget": 250,
    "isOverBudget": true,
    "overBudgetBy": 188.5
  }
}
```

Notes on the example:
- `ing-3` ("sunflower oil") is not matched to any product (`match: null`,
  `nutrition.source: "unknown"`) — the UI must display this as "no data
  available" rather than substituting a number. Its allergen check is also a
  `warning` because no product composition can be inspected; the user must
  verify the ingredient independently.
- `ing-6` is flagged as a substitution (`replacementOf`) due to `inStock:
  false` on the original item — in a real scenario `CatalogMatcher` would call
  `findReplacements` and the actual replacement product from that response
  would land in this field; the example leaves the flag in place to
  demonstrate the shape of the data.
- `summary.isOverBudget: true` is a valid terminal state (`over_budget` is also
  a valid `status`) — the UI shows a warning and a "Replan" button instead of
  hiding the overage.
- No field of the final price or total macros is sourced from the LLM draft's
  `draftKcalEstimate`/`draftProteinEstimate` — only from
  `matchedIngredients[].nutrition` and `ProductMatch.price`.

## 7. Route-to-schema mapping (summary table)

| Method | Endpoint | Request schema | Response schema |
| --- | --- | --- | --- |
| GET | `/api/health` | — | `{ status: "ok", provider: "mock" \| "silpo", db: boolean }` |
| GET | `/api/branches?query=` | `{ query?: string ≤ 100 }` | `Branch[]` (no query: the 3 branches nearest to the Kyiv centre; with a query: ≤ 50 matches) |
| GET | `/api/preferences` | — | `UserProfile` |
| PUT | `/api/preferences` | `UserProfileSchema.partial({ userId: true, updatedAt: true })` | `UserProfile` |
| POST | `/api/preferences/nutrition-target` | profile draft, same body as `PUT /api/preferences` | `{ bmrKcal, tdeeKcal, targetKcal, targetProteinG, targetFatG, targetCarbsG, toleranceRatio, isManualOverride }` — computed by `NutritionCalculator` (COOKBOOK_CONSTRAINTS §1), nothing stored |
| GET | `/api/auth/github` | — | `302` to GitHub authorization URL |
| GET | `/api/auth/github/callback` | `code`, `state` query | `302` to frontend; sets HttpOnly session cookie |
| GET | `/api/auth/me` | session cookie | `{ id: string, displayName: string, avatarId: AvatarId }` |
| POST | `/api/auth/logout` | session cookie | `204`; clears session cookie |
| PUT | `/api/account/avatar` | `{ avatarId: AvatarId }` (strict; session cookie) | `{ avatarId: AvatarId }` |
| POST | `/api/meal-plans` | `{ branchId: string }` | `MealPlanResult` (status may be an intermediate one); with `Accept: text/event-stream` — SSE `progress` events then `plan` or `error` (§5.1) |
| GET | `/api/meal-plans?limit=` | `{ limit?: 1..50 }` | `MealPlanListItem[]` (§5.1) |
| GET | `/api/meal-plans/:id` | — | `MealPlanResult` \| `ApiErrorSchema` |
| POST | `/api/meal-plans/:id/recalculate` | `{ ingredientId: string, action: "replace" }` | `MealPlanResult` |
| POST | `/api/meal-plans/:id/resize` | `{ direction: "smaller" \| "larger" }` | `MealPlanResult` |
| GET | `/api/meal-plans/:id/products/:productId` | — | `ProductCard` (§5.2) |
| DELETE | `/api/meal-plans/:id` | — | `204` (§5.2) |
| GET | `/api/silpo/connection` | — | `{ configured: boolean, connected: boolean, expiresAt: string \| null }` |
| POST | `/api/silpo/connect` | — | `{ authorizeUrl: string }` |
| GET | `/api/silpo/callback` | `code`, `state` query | `302` to `settings?silpo=connected\|error` |
| DELETE | `/api/silpo/connection` | — | `204` |
| POST | `/api/meal-plans/:id/cart/confirm` | `ConfirmCartRequestSchema` | `CartResultSchema` \| `ApiErrorSchema` |

Any route that returns an error responds with a body matching
`ApiErrorSchema`, with the correct HTTP status (`400` — VALIDATION_FAILED,
`404` — PRODUCT_NOT_FOUND/PROFILE_NOT_FOUND, `409` — OVER_BUDGET_UNRESOLVABLE/CartConflict,
`424` — PROVIDER_UNAVAILABLE, `429` — RATE_LIMITED, `401`/`403` —
AUTH_EXPIRED, `500` — INTERNAL_ERROR).

### Account avatar

`AvatarId` is one of `avocado`, `tomato`, `lemon`, `broccoli`, `mushroom`,
`carrot`, `pear`, `egg`, `pepper`, `strawberry`, `pumpkin`, `toast`.
The server randomly assigns one when creating a GitHub-linked account. Existing
accounts with no avatar receive a persistent assignment on their first `/api/auth/me`
request after the migration; concurrent reads cannot replace an explicit choice.
Repeated sign-ins preserve both the account's UUID and its chosen avatar.

`PUT /api/account/avatar` updates only the account identified by the signed session.
The body cannot supply a user ID or other fields. It needs no nutrition/preferences
profile, returns `400` for an unsupported ID or extra fields, and `401` for an
anonymous session or a missing account. Sending the same avatar again is idempotent.
Avatar choices are independent of the full `PUT /api/preferences` update.

The generated `account_avatar` migration adds nullable `User.avatarId` without
resetting existing users. Apply existing migrations to a shared database with
`npm run db:migrate --workspace=backend`, then regenerate the client with
`npm run db:generate --workspace=backend` before running the updated application.
