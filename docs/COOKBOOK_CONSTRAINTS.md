# COOKBOOK_CONSTRAINTS.md — Cooksi Business Rules

This document describes the deterministic business logic that is **not**
delegated to the LLM. Everything described here with a formula, a table, or an
algorithm is implemented as a pure, unit-tested TypeScript function in
`backend/src/domain/*`. The LLM is used only where explicitly marked "LLM
zone" — and even there, the result is checked by the code described in this
document.

The current menu creation flow checks two ready recipes together before using
local Codex with the mock catalog. For this flow, only duplicates can trigger a
second Codex call. The budget and required-product checks apply to the combined
menu. See [Local menu generation](codex-menu-generation.md).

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

## 4. Allergen checks (MVP: block obvious conflicts, warn on uncertainty)

### 4.1. Scope and positioning

Cooksi performs an automated best-effort check. It blocks direct conflicts that
it can recognize, but it does not claim that a product or dish is allergen-free.
Missing, ambiguous, or precautionary composition text produces a warning and
does not automatically reject the plan. The UI tells users with allergies to
verify the product composition and label themselves.

The supported MVP taxonomy is:

```
peanuts | tree_nuts | lactose | gluten | seafood | eggs | soy
```

`lactose` is a restriction on lactose, not an umbrella restriction on milk
or all milk-derived components. `seafood` is intentionally not split into subcategories. `other`,
free-text exclusions, vegetarian preferences, and vegan preferences are not
part of this MVP rule.

### 4.2. Sources and two-phase flow

1. **User allergens** (`UserProfile.allergens`) are the constraints against
   which all checks are evaluated.
2. **Draft validation**, before `CatalogMatcher`, checks
   `Dish.containsAllergens` and recipe ingredient names for direct supported
   matches. Every initial or repaired LLM response passes this phase.
3. **Post-catalog validation**, after matching, checks the composition of only
   the selected product for each `MatchedIngredient`. Unselected search
   candidates are not evaluated as part of the final plan.

Product composition from `ProductDetails` is the source for the post-catalog
check. The model's declaration is useful for early rejection but is never the
sole evidence that a selected product has no relevant allergen.

### 4.3. Normalized composition dictionary

The MVP dictionary supports Ukrainian and English terms plus curated aliases.
Matching normalizes case and punctuation and uses word or phrase boundaries;
an arbitrary substring inside another word is not a match.

The parser must recognize context rather than treating every alias occurrence
identically:

- a direct ingredient/composition occurrence of a selected allergen is
  `blocked`;
- “may contain”, “traces”, and their supported Ukrainian equivalents produce
  `warning` with reason `possible_trace`;
- a missing composition produces `warning` with reason
  `composition_missing`;
- wording that cannot be interpreted produces `warning` with reason
  `composition_unrecognized`;
- an unmatched product produces `warning` with reason
  `product_not_matched`;
- explicit absence wording, or parsed composition with no detected relevant
  evidence, produces `none_detected`.

`none_detected` describes the automated check result; it is not a synonym for
“safe” and must not be presented as a guarantee.

The exact alias lists, explicit-absence phrases, negation scope, Ukrainian
word-form handling, and mixed-phrase precedence are BLOCKED pending the human
decision recorded in `docs/planning-validation-decisions.md`, item 3.

### 4.4. Internal and public outcomes

| Outcome | Visibility | System behavior |
| --- | --- | --- |
| `blocked` | Internal only | Starts the bounded repair flow; it does not appear in a `ready` plan. |
| `warning` | Public on `MatchedIngredient.allergenRisk` | The plan may be shown. The UI explains the reason and asks the user to verify the label. No automatic repair is started solely because of uncertainty. |
| `none_detected` | Public on `MatchedIngredient.allergenRisk` | The automated check found no supported evidence. The general limitation notice still applies. |

The public result is relative to the allergens selected in the user's profile
and includes relevant allergens and structured warning reasons as defined in
`docs/API_CONTRACTS.md`.

### 4.5. Direct-conflict repair flow

For a direct post-catalog conflict, `MealPlanner` receives the blocked
`ingredientId` and asks the LLM to replace or remove that recipe ingredient.
The LLM must update the title, ingredient list, recipe steps, and estimates so
that the dish remains coherent. Backend code never silently swaps one food for
another while leaving the recipe unchanged.

The repaired dish passes draft validation and catalog matching again. If the
direct conflict remains, `MealPlanner` may generate one whole replacement dish.
If that replacement still has a direct conflict, the plan ends with `failed`.
There are no further automatic allergen-repair attempts.

This cap is specific to direct allergen conflicts. It does not define the
repair policy for malformed LLM output or unrelated validation failures.
Replacement `ingredientId` lifecycle and rematching scope are also BLOCKED by
`docs/planning-validation-decisions.md`, item 7.

### 4.6. User-facing limitation notice

The allergen input and every result containing an allergen warning must state,
in clear product copy, that automated checking may be incomplete and that the
user must verify the composition and package label before consumption. Exact
legal wording is outside this technical rule and requires separate review.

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
