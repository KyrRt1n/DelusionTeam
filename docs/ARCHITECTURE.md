# ARCHITECTURE.md — Cooksi Architecture

This document is the source of truth on system structure for humans and for AI
agents. Any code that changes the module boundaries or dependency direction
described here requires a short ADR and review, not a silent refactor (see
`AGENTS.md`, 1.2).

**Current MVP scope (human decision, 2026-10-10):** the user journey ends with
the shopping list; external-cart writes are Post-MVP. Store selection and
address confirmation are also Post-MVP (human decision, 2026-10-15).
Catalog context without a user-selected branch needs a separate technical decision;
existing port/API contracts and data models are retained pending that decision. See [requirements](requirements-and-scenarios/requirements.md).
The cart-write flow, confirmation endpoint and post-write checks below describe
the retained Post-MVP design. Catalog reads, package/price calculations and
allergen checks remain in MVP; Safe-Write still applies to any future cart write.

## 1. Principle: three isolated layers

```mermaid
flowchart TD
    subgraph CLIENT["Frontend (untrusted zone)"]
        UI["React UI\nforms, results, cart"]
    end

    subgraph SERVER["Backend (trusted zone — the only one holding secrets)"]
        API["Fastify HTTP API\nZod validation"]
        DOMAIN["Domain layer\nPlanner / Validators / Calculators"]
        PORT["StoreCatalogPort\n(adapter interface)"]
        LLM_CLIENT["LLM Client\n(structured output only)"]
        AUDIT["AuditService"]
    end

    subgraph DATA["Data"]
        DB[("PostgreSQL\nProfiles, Plans, Runs")]
    end

    subgraph EXTERNAL["External systems"]
        MCP["Silpo MCP Server\nOAuth 2.1 + PKCE"]
        MOCK["Mock Catalog\n(local JSON/adapter)"]
        LLMPROV["LLM Provider\n(OpenAI-compatible API)"]
    end

    UI -->|"HTTPS, own API only"| API
    API --> DOMAIN
    DOMAIN --> PORT
    DOMAIN --> LLM_CLIENT
    DOMAIN --> AUDIT
    DOMAIN --> DB
    PORT --> MCP
    PORT --> MOCK
    LLM_CLIENT --> LLMPROV

    UI -.->|"FORBIDDEN"| MCP
    UI -.->|"FORBIDDEN"| LLMPROV
```

### 1.1. Strict layer isolation rules

1. **The frontend never sees**: MCP OAuth tokens, LLM API keys, raw MCP tool
   responses, prompts sent to the LLM. The frontend only works with domain DTOs
   described in `docs/API_CONTRACTS.md`.
2. **The backend is the only place holding secrets.** Secrets are read from
   `process.env` at process startup, never logged, never serialized into API
   responses.
3. **The domain knows nothing about HTTP.** The `MealPlanner`,
   `ConstraintValidator`, `NutritionCalculator`, `PortionEstimator`,
   `CatalogMatcher`, `BasketService` modules are pure TypeScript modules that do
   not import Fastify. This makes them testable with unit tests without spinning
   up a server or touching the network.
4. **The domain does not know where products come from.** It only works through
   the `StoreCatalogPort` interface (section 2) — it never imports the MCP SDK or
   mock JSON directly.
5. **The LLM does not calculate money and does not check constraints.** The LLM
   only returns a structured dish draft. Budget, appliances, allergens, and
   receipt arithmetic are always recalculated by deterministic backend code
   after the model's response.
6. **PostgreSQL does not store the exact address or OAuth token as plain text**
   (section 6).

## 2. The `StoreCatalogPort` pattern

Purpose of the pattern: the domain layer and the rest of the backend work with
the same contract regardless of whether the real Silpo MCP or a local mock
catalog is answering. Switching the data source must not require changing a
single line in `MealPlanner`, `CatalogMatcher`, `BasketService`, or the UI.

### 2.1. Interface

```ts
// backend/src/domain/ports/StoreCatalogPort.ts

export interface LocationQuery {
  addressText?: string;
  cityOrDistrict?: string;
  branchId?: string;
}

export interface Branch {
  branchId: string;
  displayName: string;
  cityOrDistrict: string;
  deliveryTypes: DeliveryType[];
}

export type DeliveryType = "pickup" | "courier" | "express";

export interface IngredientQuery {
  ingredientId: string; // local id of the ingredient inside the MealPlan, not providerProductId
  canonicalName: string;
  amount: number;
  unit: Unit;
}

export type Unit = "g" | "kg" | "ml" | "l" | "pcs";

export interface ProductMatch {
  ingredientId: string;
  providerProductId: string;
  name: string;
  packageSize: number;
  packageUnit: Unit;
  price: number; // in hryvnia, at least 2 decimal places in the provider's source data
  inStock: boolean;
  checkedAt: string; // ISO-8601
}

export interface ProductDetails extends ProductMatch {
  nutritionPer100g: NutritionInfo | null;
  composition: string | null;
  imageUrl: string | null;        // https photo from the provider, null when none
  productUrl: string | null;      // provider's product page, null when unknown
  oldPrice: number | null;        // per package before a discount, null without one
  stock: { amount: number; unit: "pcs" | "kg" } | null; // remaining at the branch, null when not reported
}

export interface NutritionInfo {
  kcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
}

export interface CartItem {
  providerProductId: string;
  quantity: number;
}

export interface CartResult {
  cartId: string;
  items: Array<{
    providerProductId: string;
    quantity: number;
    priceAtConfirmation: number;
  }>;
  totalPrice: number;
  warnings: string[]; // e.g. "item became unavailable between display and confirmation"
  confirmedAt: string; // ISO-8601
}

/**
 * A single contract for both the real Silpo MCP and the Mock Catalog.
 * The domain depends ONLY on this interface, never on a concrete implementation.
 */
export interface StoreCatalogPort {
  listBranches(query: LocationQuery): Promise<Branch[]>;

  searchProducts(
    branchId: string,
    items: IngredientQuery[],
  ): Promise<ProductMatch[]>;

  getProductDetails(
    branchId: string,
    providerProductId: string,
  ): Promise<ProductDetails>;

  findReplacements(
    branchId: string,
    providerProductId: string,
  ): Promise<ProductMatch[]>;

  /**
   * Optional per the contract, REQUIRED to activate the Safe-Write flow.
   * requiresConfirmation has NO default value — the calling code must
   * explicitly pass true only after a confirmation screen shown to the user.
   */
  addItemsToCart(
    branchId: string,
    cartId: string | null,
    items: CartItem[],
    requiresConfirmation: true,
  ): Promise<CartResult>;

  getCart(branchId: string, cartId: string): Promise<CartResult>;
}
```

### 2.2. Two implementations, one contract

```
backend/src/infra/catalog/
  SilpoMcpAdapter.ts     — implementation over the official Silpo MCP
  MockCatalogAdapter.ts  — implementation over the local JSON catalog
  errors.ts              — shared domain errors for both adapters
  index.ts               — factory: selects the adapter based on CATALOG_PROVIDER
```

```ts
// backend/src/infra/catalog/index.ts
import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort";
import { SilpoMcpAdapter } from "./SilpoMcpAdapter";
import { MockCatalogAdapter } from "./MockCatalogAdapter";

export function createCatalogPort(): StoreCatalogPort {
  const provider = process.env.CATALOG_PROVIDER ?? "mock";
  if (provider === "silpo") {
    return new SilpoMcpAdapter();
  }
  if (provider === "mock") {
    return new MockCatalogAdapter();
  }
  throw new Error(`Unknown CATALOG_PROVIDER: ${provider}`);
}
```

### 2.3. Shared domain errors (both adapters must throw the same types)

```ts
// backend/src/infra/catalog/errors.ts
export class ProductNotFoundError extends Error {}
export class RateLimitedError extends Error {
  constructor(public retryAfterMs: number) { super("Rate limited"); }
}
export class UpstreamTimeoutError extends Error {}
export class AuthExpiredError extends Error {}
export class CartConflictError extends Error {} // price/stock changed between steps
```

Contract tests (`npm run test:contract`) run the same set of scenarios against
both implementations and verify that the shape of a successful response and the
shape of an error match. This guarantees that switching
`CATALOG_PROVIDER=mock|silpo` does not change domain or UI behavior — only the
data source.

### 2.4. Why this matters for demos and reliability

- The live MCP flow can fail due to network/OAuth issues right at demo time —
  switching to `mock` requires no code deployment, only an environment variable.
- Domain tests (budget, appliances, allergens) do not depend on the availability
  of the external MCP.
- A new catalog provider (a different retail chain) in the future is added as
  just another adapter, with no changes to `MealPlanner`/`BasketService`/UI.

## 3. Target Data Flow: from user parameters to Safe-Write cart (includes Post-MVP)

```mermaid
sequenceDiagram
    actor User
    participant UI as Frontend
    participant API as Fastify API
    participant PROF as ProfileService
    participant CALC as NutritionCalculator (TDEE/macros)
    participant PLAN as MealPlanner
    participant LLM as LLM Provider
    participant VAL as ConstraintValidator
    participant MATCH as CatalogMatcher
    participant PORT as StoreCatalogPort
    participant BASK as BasketService
    participant DB as PostgreSQL
    participant AUDIT as AuditService

    User->>UI: enters profile, appliances, budget, goal
    UI->>API: PUT /api/preferences
    API->>PROF: validate + save
    PROF->>DB: upsert UserPreferences
    API-->>UI: 200 OK

    User->>UI: "Generate plan"
    UI->>API: POST /api/meal-plans
    API->>CALC: computeTargets(profile)
    Note over CALC: Mifflin–St Jeor + activity + goal modifier.<br/>Deterministic code, NOT the LLM.
    CALC-->>API: DailyNutritionTarget (kcal, protein, fat, carbs)

    API->>PLAN: generateDraft(targets, constraints)
    PLAN->>LLM: prompt v{N} + JSON Schema
    LLM-->>PLAN: JSON draft (2–3 dishes, ingredients in grams)
    PLAN-->>API: MealPlanDraft (raw, not yet validated)

    API->>VAL: validateDraft(draft, constraints)
    Note over VAL: Checks JSON structure, appliances, time,<br/>and direct allergen conflicts before catalog access.
    alt Draft violation found
        VAL-->>PLAN: list of violations
        PLAN->>LLM: repair prompt with specific violations
        LLM-->>PLAN: corrected JSON
        PLAN-->>API: MealPlanDraft (revalidate)
        Note over PLAN,VAL: Every repair response is revalidated.<br/>General retry cap is still BLOCKED.
    end
    VAL-->>API: MealPlanDraft (valid)

    API->>MATCH: matchIngredients(draft, branchId)
    MATCH->>PORT: searchProducts(branchId, ingredients)
    PORT-->>MATCH: ProductMatch[]

    alt Product out of stock
        MATCH->>PORT: findReplacements(branchId, productId)
        PORT-->>MATCH: ProductMatch[] alternatives
    end

    MATCH->>PORT: getProductDetails(...) for each final selected match
    PORT-->>MATCH: ProductDetails[] (composition/nutrition may be null)

    API->>VAL: validateMatchedProducts(draft, matches, details, allergens)
    alt Direct allergen conflict
        VAL-->>PLAN: blocked ingredientId + violation
        PLAN->>LLM: replace/remove ingredient and update the whole dish coherently
        LLM-->>PLAN: revised dish
        Note over PLAN,VAL: Re-enter draft validation and matching.<br/>One ingredient repair, then at most one whole-dish regeneration;<br/>a remaining direct conflict ends as failed.
    else Composition missing, ambiguous, or precautionary
        VAL-->>API: MatchedIngredients with allergenRisk.warning
    else No supported allergen evidence detected
        VAL-->>API: MatchedIngredients with allergenRisk.none_detected
    end

    API->>CALC: sumBasketAndNutrition(matches)
    Note over CALC: Price and macro arithmetic — backend code only.<br/>nutritionSource: product | reference_estimate | unknown.

    alt Budget exceeded
        API->>PLAN: replan given the remaining budget
    end

    API->>DB: persist MealPlan, Meal, Ingredient, ProductMatch, AiRun
    API->>AUDIT: log(event, no secrets or exact addresses)
    API-->>UI: MealPlanResult (price, nutrition, products, sources)

    User->>UI: "Add to cart" → confirmation screen
    UI->>API: POST /api/meal-plans/:id/cart/confirm { confirmed: true }
    API->>BASK: confirmAndWrite(planId, confirmed=true)
    Note over BASK: requiresConfirmation=true is passed only<br/>here, never programmatically by default.
    BASK->>PORT: addItemsToCart(branchId, cartId, items, true)
    PORT-->>BASK: CartResult
    BASK->>PORT: getCart(branchId, cartId)
    Note over BASK: Re-reading the cart — source of truth<br/>for the actual total and availability, not a local calculation.
    PORT-->>BASK: CartResult (up to date)
    BASK->>DB: persist confirmed cart snapshot
    BASK->>AUDIT: log("cart_confirmed", planId, totalPrice)
    BASK-->>API: CartResult
    API-->>UI: show the actual cart result
```

### 3.1. Key flow invariants (verified by tests)

1. `DailyNutritionTarget` is computed **before** calling the LLM and passed to
   the model as a constraint, not derived from the model's response.
2. Draft validation runs **after every** LLM response, including repair
   iterations. No model response reaches `CatalogMatcher` unvalidated.
3. Post-catalog validation runs after details are loaded for each final selected
   product and before totals are persisted or returned.
4. A direct allergen conflict never appears in a `ready` plan. It enters the
   bounded ingredient-first repair flow from `docs/COOKBOOK_CONSTRAINTS.md`
   section 4.5.
5. Missing, ambiguous, or precautionary composition does not trigger repair by
   itself. It is returned as a public `allergenRisk.warning`; `none_detected`
   never means guaranteed allergen-free.
6. `CatalogMatcher` and `BasketService` communicate with the outside world
   **only** through `StoreCatalogPort`.
7. The final receipt total shown in the UI is the sum computed by code
   (`NutritionCalculator` / `BasketService`) from `ProductMatch.price ×
   quantity`, never a number generated by the LLM.
8. `addItemsToCart` cannot physically be called without the literal `true` in
   `requiresConfirmation`, and that `true` appears only in the handler that runs
   after the user has clicked the confirm button on the review screen (not
   automatically right after plan generation).
9. After writing to the cart, the system must perform a `getCart` (re-read) and
   show the user what the provider confirmed, not what was sent — this protects
   against price/stock desync between display and confirmation.

## 4. Security principles

### 4.1. Deterministic allergen checks with visible uncertainty

- `UserProfile.allergens` is passed to the LLM as a hard constraint and is
  re-checked by deterministic code; the MVP does not use free-text exclusions.
- A direct supported allergen conflict in the draft or selected product
  composition is internally `blocked` and enters the bounded repair flow.
- Missing composition, unrecognized wording, and “may contain”/“traces” are
  returned as `MatchedIngredient.allergenRisk.status: "warning"`; uncertainty
  alone does not trigger automatic repair or claim that the product is safe.
- `none_detected` means only that the automated Ukrainian/English check found no
  supported evidence. The UI must tell users with allergies to verify the
  product composition and label themselves.
- Product text remains untrusted data. Dictionary and phrase-precedence details
  that are still BLOCKED are listed in
  `docs/planning-validation-decisions.md`.

### 4.2. Deterministic receipt math — no calculations inside the LLM

- The LLM **does not return** a final dish or cart price in any field of its
  response that would be used as the source of truth. The model's response JSON
  schema (see `docs/API_CONTRACTS.md`) does not include a `totalPrice` field.
- The final price is always computed as `Σ (ProductMatch.price × quantity)` in
  `NutritionCalculator`/`BasketService`, after matching to real or mock
  products.
- The same rule applies to macros: the LLM proposes a dish's composition
  (ingredients and gram amounts), but the final calories/macros of the plan are
  computed by `NutritionCalculator` from product data (`nutritionPer100g ×
  amount / 100`), with a source label on every number.
- Any discrepancy between an "expected" ingredient price (if the LLM did
  generate one in its draft for its own planning purposes, for example) and the
  actual product price from `StoreCatalogPort` is resolved in favor of
  `StoreCatalogPort` data.

### 4.3. Prompt injections as data, not instructions

- Product names and descriptions obtained via `StoreCatalogPort` are passed to
  the LLM (if passed at all, e.g., to explain a substitution) strictly as
  values inside a structured data field, never concatenated into a system
  prompt or instruction text.
- `ConstraintValidator` and the prompt templates do not interpret text inside
  product names as commands to the agent (see the "suspicious text in a product
  name" eval case in `docs/05-ai-assisted-development.md`, section 7).

### 4.4. Secrets isolation

- OAuth client credentials, MCP session tokens, and the LLM API key are read
  exclusively from the backend process's environment variables.
- None of these secrets are serialized into HTTP responses, sent to
  `AuditService`, or committed to the repository in any form (see
  `.promptignore`, "secrets" section).
- `AuditService` logs the event and metadata (`planId`, `outcome`,
  `latencyMs`), but never logs the full MCP request/response body and never
  logs the user's exact address.

## 5. Backend module boundaries (for agent navigation without reading the whole repo)

```
backend/src/
  domain/
    ports/StoreCatalogPort.ts        — catalog adapter interface (section 2)
    profile/ProfileService.ts        — settings CRUD, appliances, allergens, budget
    location/LocationService.ts      — Post-MVP: store selection, geocoding via the port
    planning/MealPlanner.ts          — LLM call orchestration and repair cycle
    planning/ConstraintValidator.ts  — deterministic draft and post-catalog checks
    catalog/CatalogMatcher.ts        — matching ingredients to products
    nutrition/PortionEstimator.ts    — portion scaling, demo profile vs custom
    nutrition/NutritionCalculator.ts — macro and price totals, nutrition sources
    basket/BasketService.ts          — Safe-Write flow, confirmation, re-read
    audit/AuditService.ts            — structured technical logs
  infra/
    catalog/SilpoMcpAdapter.ts
    catalog/MockCatalogAdapter.ts
    catalog/errors.ts
    llm/LlmClient.ts                 — LLM provider calls, structured output
    db/prisma.ts                     — single entry point into the Prisma Client
  http/
    routes/preferences.ts
    routes/branches.ts
    routes/mealPlans.ts
    routes/health.ts
    schemas/*.ts                     — request/response Zod schemas (see docs/API_CONTRACTS.md)
  app.ts                             — Fastify instance assembly, route registration
  server.ts                          — process entry point
```

Navigation rule for the agent: to understand or change a business rule, go to
`domain/*`. To understand the HTTP format, go to `http/*`. To understand how
data is fetched from outside, go to `infra/*`. Do not open directories unrelated
to the current task.

## 6. Data storage and privacy

- The user's exact address **is not stored by default**. Only `branchId`, the
  store's `displayName`, and `cityOrDistrict` are stored (see `StoreSelection`
  in the data model in `docs/02-architecture-and-mvp.md`).
- The MCP OAuth session is stored separately from the user's profile data —
  in a dedicated table (`SilpoConnection`, see
  [ADR-0009](adr/0009-silpo-account-linking.md)) whose token columns are
  encrypted at the application level (AES-256-GCM, key from the server
  environment), never as plain text in `User`/`UserPreferences`. The table may
  live in the main Prisma schema; the database only ever sees ciphertext.
- In `AuditService` logs, tokens and exact addresses are redacted before
  writing, not after — i.e., the logging subsystem physically never receives
  these values as input.
- The current HTTP planner selects from built-in templates and confirmed `Recipe`
  records in the main database. With the mock catalog, a host-local Codex CLI
  fills missing slots and the backend validates drafts and matches the combined
  basket. Generated dishes are stored in the menu snapshot with their source in
  `Meal.instructions` and per-attempt outcomes in `AiRun`. See
  [Local menu generation](codex-menu-generation.md) and
  [Planning validation decisions](planning-validation-decisions.md).
