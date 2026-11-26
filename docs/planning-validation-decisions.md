# Planning Validation Decision Record

Date: 2026-09-24
Scope: planning/allergen validation decisions required before production implementation

This record reflects only decisions that are explicit in the current repository or in
the current maintainer request. `BLOCKED` means that the repository does not contain
enough human-approved direction; it is not an invitation for an implementer to choose
a policy. No conclusion below is taken from commit `edb1673`.

The 2026-11-26 menu creation decision supersedes the repair and appliance-detector
rules below for the local Codex flow. Cooksi checks explicitly named appliances
using a deterministic Ukrainian and English term list. It retries only duplicate
dishes. Other failures use the ready-dish fallback or `NO_MATCHING_DISHES`.
See [Local menu generation](codex-menu-generation.md).

## Decision status

### 1. Canonical allergen taxonomy — DECIDED AND ALIGNED

The approved MVP taxonomy is:

`peanuts | tree_nuts | lactose | gluten | seafood | eggs | soy`

Artem authorized replacing the former `milk` category with `lactose` on 2026-10-18.
`docs/API_CONTRACTS.md` now uses this set; `other` remains outside the MVP taxonomy.

### 2. Lactose, seafood, and removal of `other` — DECIDED

- `lactose` covers lactose; it does not mean all milk or milk-derived components.
  This supersedes the former umbrella `milk` decision as requested by Artem on 2026-10-18.
- `seafood` remains one coarse category; the MVP does not split fish, crustaceans, and
  molluscs.
- `other` is removed because it cannot be validated deterministically without knowing
  what the user means.
- Free-text exclusions are not added to the MVP scope. Vegetarian and vegan preferences
  are also out of scope.

### 3. Normalized composition dictionary — PARTIALLY DECIDED / BLOCKED FOR IMPLEMENTATION

The MVP dictionary supports Ukrainian and English terms plus curated aliases. Matching
uses normalized case/punctuation and word or phrase boundaries rather than arbitrary
substrings. The outcomes are:

- a direct supported allergen occurrence in an ingredient/composition is internally
  `blocked`;
- “may contain”, “traces”, a missing composition, or wording the parser cannot interpret
  produces a user-visible `warning`, not an automatic repair;
- explicit absence wording and parsed text with no detected evidence produce the public
  status `none_detected`, not a guarantee of safety.

The UI must state that automated checking may be incomplete and that users with allergies
must verify the product composition and label themselves.

Still open: the concrete per-allergen alias lists, supported explicit-absence phrases,
negation scope, Ukrainian word-form handling, and precedence when direct, negated, and
precautionary phrases occur in the same composition. These values must be recorded before
the parser and its fixtures are implemented; implementers must not invent them ad hoc.

### 4. Allergen verdict and public result — DECIDED SHAPE / CONSISTENCY RULES BLOCKED

The internal validator may use `blocked` to trigger repair. The public result belongs to
each `MatchedIngredient`, because the evidence comes from the selected product's details.
The approved public semantics are:

- `none_detected` — the automated check found no supported allergen evidence;
- `warning` — composition is missing, ambiguous, contains “may contain”/“traces”, or
  otherwise cannot be confirmed.

The public result also identifies the relevant allergen(s) and structured warning reasons
so the UI can explain the nuance. It does not use the word `safe` or imply a guarantee.
Session 0A clarified the authorized public name as `AllergenRiskSchema`; it is now part
of `MatchedIngredientSchema` as `allergenRisk` in `docs/API_CONTRACTS.md`.

Still open: the contract does not yet enforce whether `warningReasons` must be non-empty
for `warning`, empty for `none_detected`, or exactly what `relevantAllergens` contains for
missing/unrecognized composition. A discriminated union or equivalent Zod refinement
requires a maintainer decision.

### 5. Two-phase validation flow — DECIDED AND ALIGNED

1. Draft validation runs after every initial or repaired LLM response and before
   `CatalogMatcher`. It checks schema, appliances, time, and obvious allergen conflicts.
2. Post-catalog validation runs after matching and selected-product details. A direct
   allergen match triggers repair; missing or ambiguous composition returns a warning
   without automatic repair.

Only the selected product for each ingredient needs allergen evaluation; catalog search
candidates that were not selected are not part of the final plan.

`docs/ARCHITECTURE.md` and `docs/02-architecture-and-mvp.md` now describe this same
pre-catalog/post-catalog flow.

### 6. Maximum repair attempts and failed repair response — PARTIALLY DECIDED / BLOCKED

For a post-catalog direct allergen match, the cap is one ingredient-level repair followed
by one whole-dish regeneration. If the regenerated dish still has a direct conflict, the
plan ends with `failed`; there is no further automatic attempt. Every LLM repair response
is revalidated before catalog matching.

The repository still lacks a human decision for malformed LLM responses and non-allergen
draft violations. The one-cycle nutrition rule in `docs/COOKBOOK_CONSTRAINTS.md` section
1.7 remains unchanged and must not be silently generalized.

It is also unresolved whether exhausted generation returns `ApiErrorSchema` with
`VALIDATION_FAILED` or a `MealPlanResult` with status `failed`. The current result schema
requires full dishes, matches, and summary data even for intermediate/failed statuses,
which may not exist when validation fails early.

### 7. Post-catalog `blocked` behavior — DECIDED FLOW / IDENTITY RULE BLOCKED

The first repair asks the LLM to replace or remove the specific blocked recipe ingredient
and to update the dish title, ingredient list, steps, and estimates consistently. Backend
code must not silently substitute one ingredient while leaving the recipe unchanged. The
repaired dish is fully revalidated and rematched. If it still conflicts, one whole-dish
regeneration is allowed, followed by `failed` if the conflict remains.

The cookbook and architecture now record the ingredient-first bounded repair flow.
Still open: whether a replacement receives a new `ingredientId`, which old
`MatchedIngredient` records are discarded, and whether rematching is limited to the
changed ingredient or reruns for the whole revised dish.

### 8. MVP recipe-step/appliance detector scope — BLOCKED

The repository requires a cross-check between recipe steps and declared appliances and
provides a cooking-technique reference table, but it does not define the MVP detector's
supported languages, phrase set, normalization, ambiguity handling, or whether matching
is token-, phrase-, or rule-based. Maintainer/product-owner scope is required before
implementation.

The unresolved choice is between a small deterministic Ukrainian/English phrase map,
trusting only `requiredAppliances`, or another explicitly approved MVP rule. Until then,
section 2 defines the appliance constraint but not an implementable step-text detector.

### 9. Permission to change `docs/API_CONTRACTS.md` — GRANTED AND APPLIED

The maintainer explicitly granted permission on 2026-09-24 to align the allergen taxonomy
and public warning result. The change is limited to the decisions in this record; it does
not authorize unrelated future public-contract changes.

### 10. Permission to reprioritize the current `SCRATCHPAD.md` Task Queue — BLOCKED / NOT GRANTED

The maintainer authorized API-contract and cookbook alignment, but did not authorize
reordering, replacing, or reprioritizing the existing Task Queue. The queue therefore
remains unchanged pending explicit human direction.

### 11. Silpo MCP integration, Stage 1 — DECIDED (2026-11-21)

Decided by Artem (Database owner) on 2026-11-21 after the Stage 0 spike
(`docs/silpo-mcp-spike.md`); recorded in [ADR-0009](adr/0009-silpo-account-linking.md),
now Accepted. Plan: `docs/silpo-mcp-integration-plan.md`.

1. **Delivery context in MVP:** one default store from the environment, `SelfPickup`.
   The backend picks the first `available: true` slot from `silpo_get_time_slots`
   called with `start` = now. Context from the user's Silpo cart and store selection
   stay Post-MVP.
   - Default store: «Сільпо», вул. Сагайдачного, 41 (Podil, ~0.2 km from NaUKMA),
     `branchId` `1edb6b34-6894-674e-9198-bf2cac88bd3a`, `externalId` `2034`.
   - Checked live 2026-11-21: 58 available pickup slots from now; `silpo_find_products_batch`
     with this branch, `SelfPickup` and a slot returns products. Slots requested without
     `start` include past slots with `available: false`.
2. **`StoreCatalogPort`:** domain signatures unchanged. The adapter is created per
   request (`catalogFor(userId)`) and keeps the token, delivery context and the
   `id → slug / companyId` map from search results.
3. **Schema:** one model `SilpoConnection` (unique `userId`, encrypted `accessTokenEnc`,
   nullable encrypted `refreshTokenEnc`, `expiresAt`, timestamps, cascade on user
   delete). `client_id` is registered once per environment and kept in env; PKCE
   verifier and `state` in a short-lived signed cookie; AES-256-GCM with
   `v1:iv:tag:ct` packing. Permission to change `schema.prisma` and add a migration:
   GRANTED by Artem.
4. **API:** `POST /api/silpo/connect`, `GET /api/silpo/callback`,
   `GET /api/silpo/connection`, `DELETE /api/silpo/connection`; new error codes
   `SILPO_NOT_CONNECTED`, `SILPO_REAUTH_REQUIRED`; MCP failure stays
   `424 PROVIDER_UNAVAILABLE`. Permission to extend the public API contract: GRANTED.
5. **Not connected / refresh failed:** fall back to the mock catalog with a
   "demo data" label instead of an error.
6. **Environment:** `SILPO_MCP_URL`, `SILPO_OAUTH_CLIENT_ID`, `SILPO_OAUTH_REDIRECT_URI`,
   `SILPO_TOKEN_ENC_KEY`, `SILPO_DEFAULT_BRANCH_ID` in `.env.example`: GRANTED.
7. **Dependency:** `@modelcontextprotocol/sdk`: GRANTED.
8. **Safe-Write wording:** `CLAUDE.md` and `AGENTS.md` now name `silpo_add_cart_products`
   and `silpo_update_cart_products` (the old `silpo_add_or_update_cart_products` is
   deprecated). Cart writes remain Post-MVP.
9. **Storage wording:** `docs/ARCHITECTURE.md` §6 clarified — a dedicated table with
   application-level encryption inside the main Prisma schema is allowed.

Open (not decided here): whether the pickup `serviceFee` (9 UAH) and `minOrderCost`
(199 UAH) count toward the meal-plan budget; token TTL and refresh rotation (to be
observed when the backend OAuth flow exists).

## Additional MVP scope decisions

- User feedback such as “this dish does not work for me” and a reason for rejection is a
  future feature to remember, not part of the current implementation or active Task Queue.
- The UI will show an allergen-check limitation notice near allergen input and with result
  warnings. The exact legal wording is not decided by this technical record.
- Product-details call batching, caching, and provider-specific optimization remain an
  implementation-design question; this record only limits validation to selected products.

## Open questions before production implementation

1. **High:** approve the concrete normalized allergen aliases and phrase-precedence rules.
2. **High:** choose the general malformed/schema/appliance/time repair cap and terminal
   response (`ApiErrorSchema` versus a status-specific result schema).
3. **High:** choose the MVP recipe-step/appliance detector rule.
4. **Medium:** define `AllergenRiskSchema` cross-field invariants.
5. **Medium:** define replacement `ingredientId` and rematching semantics.
6. **Process:** authorize or reject Task Queue reprioritization.

## Implementation gate

Architecture and business-rule documents are aligned for the decisions already made.
Production implementation remains blocked on the unresolved parts of items 3, 4, 6, 7,
and 8. The existing Task Queue stays unchanged under item 10.
