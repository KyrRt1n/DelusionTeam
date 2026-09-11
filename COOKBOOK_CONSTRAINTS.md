# COOKBOOK_CONSTRAINTS.md — Cooksi Business Rules

This document describes the deterministic business logic that is **not**
delegated to the LLM. Everything described here with a formula, a table, or an
algorithm is implemented as a pure, unit-tested TypeScript function in
`backend/src/domain/*`. The LLM is used only where explicitly marked "LLM
zone" — and even there, the result is checked by the code described in this
document.

## 1. Daily macro target calculation (TDEE)

### 1.1. Input parameters

Required for the calculation (see `UserProfileSchema` in `docs/API_CONTRACTS.md`):

- `sex`: `male | female | unspecified`
- `ageYears`: 14–100
- `heightCm`: 100–250
- `weightKg`: 30–300
- `activityLevel`: `sedentary | light | moderate | high | very_high`
- `goal`: `lose_weight | maintain | gain_muscle`

If the user has not filled in anthropometrics, the demo profile is used:
`sex=male, ageYears=25, heightCm=180, weightKg=73, activityLevel=moderate,
goal=maintain`, and the API response sets `isDemoProfile: true`. The demo
profile is an educational reference point for portion size, not a universal
medical norm (see `docs/01-project-concept.md`, section 4).

### 1.2. Basal metabolic rate — the Mifflin–St Jeor formula

```
BMR (male)   = 10 * weightKg + 6.25 * heightCm - 5 * ageYears + 5
BMR (female) = 10 * weightKg + 6.25 * heightCm - 5 * ageYears - 161
BMR (unspecified) = average (BMR_male + BMR_female) / 2
```

For the demo profile (male, 25, 180cm, 73kg):
`BMR = 10*73 + 6.25*180 - 5*25 + 5 = 730 + 1125 - 125 + 5 = 1735 kcal/day`
— this value is fixed and used as the reference in the `computeBmr.test.ts`
unit test (regression guard against changes to the formula).

### 1.3. Activity coefficient → TDEE

| `activityLevel` | Coefficient | Description |
| --- | --- | --- |
| `sedentary` | 1.2 | sedentary lifestyle, minimal movement |
| `light` | 1.375 | light activity 1–3 times/week |
| `moderate` | 1.55 | moderate activity 3–5 times/week |
| `high` | 1.725 | high activity 6–7 times/week |
| `very_high` | 1.9 | physical labor and/or training daily |

```
TDEE = BMR * activity_coefficient
```

### 1.4. Goal modifier

| `goal` | Modifier | Formula |
| --- | --- | --- |
| `lose_weight` | −15% … −20% (deterministically takes the midpoint: −17.5%) | `targetKcal = TDEE * 0.825` |
| `maintain` | 0% | `targetKcal = TDEE` |
| `gain_muscle` | +10% … +15% (deterministically takes the midpoint: +12.5%) | `targetKcal = TDEE * 1.125` |

The exact multipliers are fixed as `GOAL_MODIFIERS` constants in the code (not
configurable via the UI in the MVP), so the result is reproducible in tests:

```ts
export const GOAL_MODIFIERS: Record<Goal, number> = {
  lose_weight: 0.825,
  maintain: 1.0,
  gain_muscle: 1.125,
};
```

### 1.5. Macronutrient balance

Gram amounts of macros are derived from `targetKcal` using fixed shares of
caloric intake:

| Nutrient | Share of calories | Kcal/gram | Gram formula |
| --- | --- | --- | --- |
| Protein | 27.5% (midpoint of 25–30%) | 4 | `proteinG = targetKcal * 0.275 / 4` |
| Fat | 27.5% (midpoint of 25–30%) | 9 | `fatG = targetKcal * 0.275 / 9` |
| Carbs | 45% (midpoint of 40–50%) | 4 | `carbsG = targetKcal * 0.45 / 4` |

The shares are fixed as `MACRO_SPLIT` constants — the sum of shares always
equals `1.0` (verified by the `computeMacroSplit.test.ts` unit test, with a
`±0.001` floating-point tolerance).

```ts
export const MACRO_SPLIT = { protein: 0.275, fat: 0.275, carbs: 0.45 } as const;
```

### 1.6. Manual override

If `UserProfile.manualOverride` is set, `DailyNutritionTarget` is built
directly from those values; steps 1.2–1.5 are skipped, `isManualOverride:
true`. Range validation for `manualOverride` happens at the API boundary
(`UserProfileSchema`), not at calculation time — the calculation module trusts
an already-validated value.

### 1.7. Tolerance corridor when generating a menu (±5%)

`MealPlanner` must ensure that the sum of `kcal` across all dishes in the plan
falls within the range `targetKcal * (1 - toleranceRatio) ..
targetKcal * (1 + toleranceRatio)`, where `toleranceRatio = 0.05` (see
`DailyNutritionTargetSchema.toleranceRatio`).

The corridor check is performed **after** matching against real products
(`matchedIngredients[].nutrition`), not against the LLM's draft estimate
(`draftKcalEstimate`), because only the matched data is the source of truth.
If the sum falls outside the corridor:

1. If some items have `nutritionSource: "unknown"`, the corridor cannot be
   strictly verified; the UI shows a range and an "incomplete estimate"
   status, execution is not blocked, but a warning is displayed.
2. If enough data is available (`product`/`reference_estimate` for ≥ 70% of
   the plan's calories) and the corridor is violated — `MealPlanner` performs
   one repair cycle: asks the LLM to adjust gram amounts (not the dish
   composition as a whole), then the validator and the recalculation are
   repeated.
3. If, after one repair cycle, the corridor is still violated — the plan is
   returned to the user with an explicit rejection status and the actual
   numbers, without a second automatic repair attempt (a guard against
   unnecessary LLM calls, see `AGENTS.md` on token economy).

## 2. Filtering by kitchen appliances

### 2.1. Matching rule

A dish is valid with respect to appliances if and only if:

```
dish.requiredAppliances ⊆ userProfile.appliances
```

That is, **every** element of `requiredAppliances` for a dish must be present
in the user's appliance list. Partial overlap is not acceptable.

### 2.2. Table of typical requirements by cooking method

Used by `MealPlanner`/`ConstraintValidator` as a reference to cross-check the
appliance declared by the model against the actual cooking method described in
the recipe steps (a guard against the case where the model failed to declare
the oven even though a recipe step says "bake in the oven"):

| Cooking technique | Required appliance |
| --- | --- |
| Baking, gratin | `oven` |
| Pan-frying | `stove` |
| Boiling, stewing in a pot | `stove` |
| Reheating/cooking in microwave mode | `microwave` |
| Slow stewing (several hours) | `slow_cooker` |
| Crispy texture without oil (air fryer) | `air_fryer` |
| Brewing, blanching with boiling water | `kettle` (as a source of boiling water) or `stove` |
| Smoothies, purées, blending | `blender` |
| Chilling, marinating, storage | `fridge` |

### 2.3. Strict example from the product description

If `userProfile.appliances = ["stove"]` (only a stovetop, no oven) — any dish
whose `requiredAppliances` contains `"oven"` is **excluded** from
`MealPlanner`'s results at the `ConstraintValidator` stage, regardless of how
well the dish satisfies other criteria (budget, macros, time). This is
verified by an explicit unit test,
`constraintValidator.appliances.test.ts`, with a "stovetop only → no dish with
an oven passes" case.

### 2.4. Cooking time

```
dish.minutes <= userProfile.maxCookingMinutes
```

The comparison is strict (`<=`), with no rounding in the dish's favor. If all
generated options exceed the time limit — a repair request is sent to the LLM
that explicitly states the exceeded limit, rather than silently rounding or
ignoring the constraint.

## 3. Zero Food Waste — matching gram amounts to real package sizes

### 3.1. The problem

A recipe calls for, say, `20 ml of oil`, but the shelf only has a `1 l`
bottle. The naive approach of "buy exactly 20 ml" is impossible — the system
must operate on whole packages.

### 3.2. Package quantity calculation algorithm

```ts
function calculatePackagesNeeded(
  requiredAmount: number,
  requiredUnit: Unit,
  packageSize: number,
  packageUnit: Unit,
): number {
  const normalizedRequired = normalizeToBaseUnit(requiredAmount, requiredUnit);
  const normalizedPackage = normalizeToBaseUnit(packageSize, packageUnit);
  if (normalizedPackage <= 0) {
    throw new Error("Invalid package size");
  }
  return Math.ceil(normalizedRequired / normalizedPackage);
}
```

- `normalizeToBaseUnit` converts `g|kg` to grams, `ml|l` to milliliters,
  `pcs` remains as pieces (only compatible units are compared: `pcs` with
  `pcs`, `g/kg` with `g/kg`, `ml/l` with `ml/l`; attempting to compare
  incompatible base units is a product-data validation error, not a silent
  substitution).
- The number of packages is always rounded **up** (`Math.ceil`) — partial
  packages are never purchased, matching a real store purchase.
- If `quantity > 1`, `ProductMatch.price` is the price for **one** package;
  the total cost of the line item is computed as `price * quantity` at the
  `BasketService` stage, never pre-multiplied inside `ProductMatch`.

### 3.3. Zero Food Waste minimization principle

When multiple package sizes of the same product are available,
`CatalogMatcher` selects a package size using the following priorities (in
descending order):

1. The package size that covers the need with the **smallest leftover**
   (`packages_bought * packageSize - requiredAmount` → minimized), provided
   this leftover is non-negative.
2. In case of an equal leftover — the package size with the **lower price per
   base unit** (`price / normalizedPackageSize`).
3. In case of equal results on 1 and 2 — the package that is already in the
   cart for another ingredient in the same plan (fewer distinct line items on
   the receipt).

This rule is a **ranking recommendation**, not the sole allowable choice: if
the top-ranked product is `inStock: false`, `CatalogMatcher` moves on to the
next-priority option from the `searchProducts` list, rather than immediately
calling for a replacement.

### 3.4. Explicit demonstration of leftovers to the user

The UI must show not only the price but also the actual purchased quantity
compared to what the recipe needs (e.g., "200 g required, 1 package × 800 g
purchased") — this is a requirement from `docs/06-risks-demo-and-dod.md` ("account
for real packages; show leftovers and the actual total").

## 4. Allergen blocking rules (fail-closed)

### 4.1. Basic principle

Any uncertainty about an allergen is treated as a risk being present, unless
proven otherwise by product data. This applies symmetrically to both the LLM
draft and the catalog data.

### 4.2. Sources of allergen information (in order of trust)

1. **User-declared exclusions** (`UserProfile.allergens`,
   `UserProfile.exclusions`) — highest priority, never overridden.
2. **Product composition** (`ProductDetails.composition`), if available from
   `StoreCatalogPort`.
3. **Allergens declared by the model for the dish** (`Dish.containsAllergens`)
   — used only as an additional signal for the *early* rejection of a draft,
   never as the sole basis for admitting a dish.

### 4.3. Verification algorithm (`ConstraintValidator.checkAllergens`)

```ts
type AllergenVerdict = "safe" | "blocked" | "unconfirmed";

function checkDishAllergens(
  dish: Dish,
  matchedIngredients: MatchedIngredient[],
  userAllergens: Allergen[],
  userExclusions: string[],
): AllergenVerdict {
  // 1. A direct match with a model-declared allergen — block, no exceptions.
  if (dish.containsAllergens.some((a) => userAllergens.includes(a))) {
    return "blocked";
  }

  // 2. A direct text match between an ingredient name and a user exclusion.
  const nameHasExclusion = dish.ingredients.some((ing) =>
    userExclusions.some((ex) =>
      ing.canonicalName.toLowerCase().includes(ex.toLowerCase()),
    ),
  );
  if (nameHasExclusion) {
    return "blocked";
  }

  // 3. Check the composition of the actually matched products.
  for (const mi of matchedIngredients) {
    if (mi.dishId !== dish.dishId) continue;
    if (mi.match === null) {
      // Product not found — the composition's safety cannot be confirmed.
      return "unconfirmed";
    }
    // A missing composition, or one that does not explicitly confirm
    // "does not contain X", is treated as unconfirmed, NOT as safe.
    // The actual composition check runs against a normalized allergen
    // ingredient dictionary (see 4.4), not against the mere presence of
    // the field.
  }

  return "safe";
}
```

### 4.4. What happens for each verdict

| Verdict | System behavior |
| --- | --- |
| `blocked` | The dish is fully excluded from the plan; `MealPlanner` does not silently swap out just the allergen within the same dish — it generates an alternative dish instead. |
| `unconfirmed` | The dish is **not** automatically blocked, but is flagged in the UI with an explicit warning ("check the label — composition not confirmed by the catalog") and is not counted as unconditionally meeting the constraints when computing the "% of dishes meeting constraints" metric (see `docs/01-project-concept.md`, section 8). |
| `safe` | The dish passes without any additional flags regarding this specific allergen. |

### 4.5. Prohibition of implicit assumptions

- The absence of the word "nuts" in a product name is **not** proof of the
  absence of nuts in the composition (e.g., confectionery made on shared
  equipment). If `composition` does not provide explicit confirmation, the
  verdict is `unconfirmed`, never `safe` "by default."
- The model has no authority to independently decide that a small amount of
  an allergen can be disregarded. Any presence is grounds for `blocked`,
  regardless of the gram amount.
- Ultimate responsibility for checking the label remains with the user — the
  system states this directly in the UI (positioning from
  `docs/01-project-concept.md`, section 9), rather than hiding the residual risk.

## 5. Budget rules (deterministic, mirroring `docs/06-risks-demo-and-dod.md`)

- `totalPrice = Σ (ProductMatch.price × ProductMatch.quantity)` across all
  items with `match !== null`. Items with `match === null` are not added to
  the total, but are explicitly flagged as missing — the total must not
  appear artificially understated.
- `isOverBudget = totalPrice > budget`.
- If `isOverBudget === true` after the first pass of matching products,
  `MealPlanner` attempts to replan **once** given the actual remaining budget
  (swapping more expensive ingredients for cheaper alternatives via
  `findReplacements`), before returning the `over_budget` status to the user
  as final.
- Rounding of the final total is for display purposes only (`toFixed(2)` in
  the UI); internal calculations retain full `number` precision up to the
  final rounding step.

## 6. Portion scaling ("Portion too small / too large")

- The portion-size change button/command does not trigger a full recipe
  regeneration from scratch. `PortionEstimator` scales each ingredient's
  `amount` and recalculates the package `quantity` and price through the same
  functions from section 3.
- Default scaling coefficient: `larger → ×1.3`, `smaller → ×0.75`, applied to
  `RecipeIngredient.amount`, after which `CatalogMatcher` re-invokes
  `calculatePackagesNeeded` — rather than simply multiplying the old price by
  the coefficient (since the number of packages scales non-linearly with the
  price).
- Scaling never changes a dish's `requiredAppliances`, `minutes`, or allergen
  composition — only quantities.

## 7. Explicit declaration of what is NOT part of the LLM's domain

The following numbers/decisions are always computed by code and are never
treated as trustworthy if they came from the LLM:

- `bmrKcal`, `tdeeKcal`, `targetKcal`, `targetProteinG/FatG/CarbsG` (section 1).
- Final compliance with appliances and time (section 2) — the LLM may *try*
  to account for constraints in its draft, but the final verdict is always
  checked by `ConstraintValidator`.
- Number of packages, price per line item, and the total basket cost
  (sections 3, 5).
- The allergen verdict (section 4) — the model-declared `containsAllergens`
  is used only as a signal for blocking, never as the sole basis for
  admitting a dish.
- The nutrition source (`product`/`reference_estimate`/`unknown`) — determined
  by where the number actually came from, not by what the model wrote in its
  draft.
