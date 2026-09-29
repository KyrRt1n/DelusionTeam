# SCRATCHPAD.md — Current Session Working File

This file is the single source of truth for "what's happening right now" for any agent
connecting to the repository. Before starting work, an agent must read this file
in full (it's designed to be short). After completing a task, an agent must update it
(see `AGENTS.md`, section 6). Don't turn this file into an archive — old entries from
`Recent Decisions` older than ~10 items are moved to `docs/decisions-log.md` (once it
has been created) manually by a human or as a separate task, not automatically at every step.

If multiple agents, or an agent and a human, are working on the repository at the same
time, edits to this file follow a "last write wins" policy: before saving its own
changes, an agent must re-read the current version of the file and carefully merge
its edit into it, rather than overwriting the whole file from memory.

Last updated: 2026-09-25 (ESLint configured; full verify blocked by missing tests; Task Queue unchanged).

---

## Current Focus

**Week 1 — "Shared Vision and Risk Verification" (see `docs/04-roadmap-10-weeks.md`).**

Goal of the week: turn the idea into an agreed, scoped MVP; stand up the repository
skeleton; confirm that the technical spike toward the "Silpo" MCP either works, or
produces a written, documented blocker by the end of the week.

Active subtask right now: **repository initialization** — workspace structure,
base configs (TypeScript, ESLint, Prettier, Vitest), empty modules
per the map from `docs/ARCHITECTURE.md` section 5, with no business logic inside them.

Not in focus this week (don't start early): menu generation via LLM,
integrating the real MCP catalog into domain code, results UI and cart. That's Weeks
2–5 per the roadmap.

Completed documentation alignment (2026-09-24; Task Queue was not reprioritized):

1. Align the planning-validation decision record, public API contract, and cookbook;
   keep unresolved implementation choices explicitly BLOCKED.
2. Align `docs/ARCHITECTURE.md` and `docs/02-architecture-and-mvp.md` with the decided
   two-phase validation and bounded ingredient-first repair flow, then re-run typecheck.

---

## Task Queue (maximum 5 tasks; don't add a sixth until one is closed)

Before starting a task, an agent marks its status in square brackets after the id,
e.g. `[repo-init | in progress]`. Items without a status marker are considered
`queued` (not yet started). If an agent stops work on a task without finishing it,
it must leave the status as `in progress` and add a short note directly under the
task item ("Interim status: …"), so the next agent understands what has already been
done inside the task, not just that it isn't closed yet.

The [prisma-schema-draft] task logically depends on the result of [mcp-spike]: the
shape of the MCP response affects the structure of `ProductMatch`. If [mcp-spike] is
not finished by the time [prisma-schema-draft] starts, it's fine to begin the schema
draft from `docs/02-architecture-and-mvp.md` data, but the field that depends on the MCP
response shape should be marked as provisional and refined once [mcp-spike] is done.

1. **[repo-init]** Create npm workspaces (`frontend`, `backend`), a root
   `package.json` with the scripts from `AGENTS.md` section 4 (`dev`, `lint`, `typecheck`,
   `test`, `verify`), base `tsconfig.json` (strict) for both workspaces.
   - Acceptance: `npm install && npm run typecheck --workspaces --if-present`
     passes without errors on the empty module stubs.

2. **[docker-skeleton]** Add `docker-compose.yml` with `frontend`,
   `backend`, `postgres` services; `.env.example` with the variables `DATABASE_URL`,
   `CATALOG_PROVIDER=mock`, `LLM_API_KEY`, `LLM_BASE_URL`, `MCP_SERVER_URL`,
   `MCP_OAUTH_CLIENT_ID`.
   - Acceptance: `docker compose up --build` brings up three containers, `postgres`
     passes its healthcheck. This task requires explicit permission to change the Docker
     configuration per `AGENTS.md` item 1.2 — confirmed by the human within
     Week 1.

3. **[mcp-spike]** Technical spike: connect to `https://mcp.silpo.ua/mcp` via
   Streamable HTTP, complete OAuth 2.1 + PKCE (test/sandbox credentials), call
   `tools/list`, call one read-only tool (e.g. a store-branch search) and
   log (without secrets) the raw shape of the response for comparison against the schema in
   `docs/ARCHITECTURE.md` section 2.
   - Acceptance: either a successful call with a saved (masked) example
     response in `docs/mcp-spike-notes.md`, or an entry in `Known Blockers` below with
     the exact reason for failure (401/domain unreachable/other error) no later than the end
     of Week 1.

4. **[prisma-schema-draft]** Create a first draft of `backend/prisma/schema.prisma`
   based on the data model from `docs/02-architecture-and-mvp.md` section 6 (`User`,
   `UserPreferences`, `StoreSelection`, `MealPlan`, `Meal`, `Ingredient`,
   `ProductMatch`, `AiRun`), without a migration — schema only, for review.
   - Acceptance: `npx prisma validate` passes; PR with the schema up for review, the migration
     is created as a separate task after approval (see `AGENTS.md` item 1.2).

5. **[risk-register-seed]** Copy the risk register from `docs/06-risks-demo-and-dod.md`
   into the repository's `docs/risk-register.md` as a living document (with a "status" field and
   "date last reviewed" field for each risk), so that it gets updated over the course of
   sprints instead of staying only in the original project documentation.
   - Acceptance: the file is created, contains all 11 risks from the original table,
     plus two new empty fields per risk.

---

## Known Blockers

### [BLOCKER] Session 0A PR creation channel unavailable
- Discovered: 2026-09-25, task session-0a-contract-clarification
- Symptom: Commit `c788456` and its feature branch were pushed successfully, but the
  environment has no `gh` executable and the in-app browser runtime failed twice with
  `failed to write kernel assets`, so the GitHub PR form could not be submitted.
- Already checked: Push returned GitHub's branch-specific new-PR URL; checked for `gh`;
  reset the computer-use runtime and retried the GitHub form once.
- Proposed fallback: Open the saved GitHub new-PR URL and submit the prepared title/body,
  or install/connect an approved GitHub integration and retry PR creation.
- Who decides: Maintainer/tooling owner.

### [BLOCKER] Full verify has no test files to execute
- Discovered: 2026-09-25, task eslint-tooling-setup
- Symptom: ESLint is installed and `npm run lint` passes, but `npm run verify` stops at
  `npm run test` because Vitest finds no test files in either workspace and exits with
  code 1.
- Already checked: `npm run lint` passes for frontend and backend; the lint and typecheck
  stages inside `npm run verify` also pass before both Vitest runs report "No test files
  found".
- Proposed fallback: Add real smoke/unit tests as a separate scoped task. Do not add
  `--passWithNoTests`, because that would weaken the required verification instead of
  supplying the missing coverage.
- Who decides: Maintainer/product owner; test scope must be selected without expanding
  this dependency-setup task.

### [BLOCKER] Planning-validation policy gaps
- Discovered: 2026-09-24, task planning-validation-decision-record
- Symptom: The maintainer resolved the allergen taxonomy, composition matching,
  two-phase flow, public warning semantics, and allergen-repair cap, and explicitly
  authorized alignment of the API, cookbook, architecture, and high-level MVP document.
  Production work is still blocked on the concrete allergen aliases/phrase precedence,
  `allergenRisk` cross-field invariants, the general malformed/schema/appliance/time
  repair and terminal response, replacement `ingredientId`/rematching semantics, and
  the MVP recipe-step/appliance detector. Permission to reprioritize this Task Queue has
  not been granted.
- Already checked: Current `docs/API_CONTRACTS.md`, `docs/COOKBOOK_CONSTRAINTS.md`
  sections 2 and 4 plus the repair rule in section 1.7, `docs/ARCHITECTURE.md` sections
  3–5, and both files under `backend/src/domain/planning/`. Detailed item-by-item status
  is recorded in `docs/planning-validation-decisions.md`.
- Proposed fallback: Treat the aligned documents as authoritative only for decisions
  marked DECIDED. Do not implement items marked BLOCKED in
  `docs/planning-validation-decisions.md`; keep the Task Queue unchanged.
- Who decides: Maintainer/product owner; explicit maintainer authorization is still
  required for Task Queue reprioritization and any further unrelated public API change.

Blocker entry format:

```
### [BLOCKER] <short name>
- Discovered: <date>, task <task-id>
- Symptom: <what specifically doesn't work>
- Already checked: <diagnostic steps>
- Proposed fallback: <e.g. CATALOG_PROVIDER=mock until resolved>
- Who decides: <role/participant from docs/03-team-roles.md>
```

---

## Recent Decisions

### [DONE] eslint-tooling-setup — local workspace linting
- Date: 2026-09-25
- What was done: Added supported ESLint 10, TypeScript ESLint, browser/Node globals, and
  React Hooks/Fast Refresh rules as root dev dependencies with a shared flat config.
  Underscore-prefixed unused route parameters are allowed explicitly for current stubs;
  ordinary unused parameters remain errors.
- Verified by: `npm install` completed; `npm run lint` passed for frontend and backend;
  `npm run verify` passed lint and typecheck, then stopped because no tests exist.
- Files affected: `package.json`, `package-lock.json`, `eslint.config.mjs`, `SCRATCHPAD.md`.
- Next step: Add scoped smoke/unit tests so the full verify command can complete.

### [DONE] session-0a-contract-clarification — public allergen risk naming
- Date: 2026-09-24
- What was done: With explicit human approval for Session 0A, standardized the public
  per-product result as `MatchedIngredient.allergenRisk` / `AllergenRiskSchema` while
  preserving the approved taxonomy, warning semantics, internal `blocked` outcome, and
  two-phase draft/post-catalog validation flow. No production code or Task Queue item was
  changed.
- Verified by: `npm run typecheck --workspaces --if-present` — passed for frontend and backend.
- Files affected: `docs/API_CONTRACTS.md`, `docs/COOKBOOK_CONSTRAINTS.md`,
  `docs/ARCHITECTURE.md`, `docs/02-architecture-and-mvp.md`,
  `docs/planning-validation-decisions.md`, `SCRATCHPAD.md`.
- Next step: Resolve the remaining implementation blockers already listed below before
  production implementation.

### [DONE] planning-validation-document-alignment — architecture and open questions
- Date: 2026-09-24
- What was done: Aligned the detailed architecture and high-level MVP document with the
  approved two-phase validation, selected-product details, public warning, and bounded
  ingredient-first repair flow. Reclassified partially specified decisions and listed
  the remaining questions by severity instead of inventing implementation rules.
- Verified by: `npm run typecheck --workspaces --if-present` — passed for frontend and backend.
- Files affected: `docs/API_CONTRACTS.md`, `docs/COOKBOOK_CONSTRAINTS.md`,
  `docs/ARCHITECTURE.md`, `docs/02-architecture-and-mvp.md`,
  `docs/planning-validation-decisions.md`, `SCRATCHPAD.md`.
- Next step: Maintainer resolves open items 3, 4, 6, 7, 8, and Task Queue permission in
  item 10 before production implementation.

### [DONE] planning-validation-contract-alignment — allergen API and cookbook rules
- Date: 2026-09-24
- What was done: With explicit maintainer permission, replaced `lactose`/`other` with
  the approved `milk` taxonomy, removed free-text `exclusions`, added a public per-product
  `allergenCheck` (renamed to `allergenRisk` by Session 0A), and aligned cookbook rules
  with warning-on-uncertainty and bounded
  ingredient-first repair. This keeps the MVP useful without presenting automated checks
  as a safety guarantee.
- Verified by: `npm run typecheck --workspaces --if-present` — passed for frontend and backend.
- Files affected: `docs/API_CONTRACTS.md`, `docs/COOKBOOK_CONSTRAINTS.md`,
  `docs/planning-validation-decisions.md`, `SCRATCHPAD.md`.
- Next step: Architecture alignment is recorded in the newer entry above; resolve the
  remaining blocked decisions before implementation.

### [DONE] planning-validation-decision-record — audit decisions and blockers
- Date: 2026-09-24
- What was done: Added and refined a targeted decision record for all ten requested
  planning-validation questions. Maintainer-approved MVP decisions now cover the `milk`
  umbrella taxonomy, removal of `other`, Ukrainian/English composition aliases, warning
  semantics, two-phase validation, and ingredient-first allergen repair. Feedback and
  vegetarian/vegan preferences are explicitly deferred.
- Verified by: `npm run typecheck --workspaces --if-present` — passed for frontend and backend.
- Files affected: `docs/planning-validation-decisions.md`, `SCRATCHPAD.md`.
- Next step: API/cookbook alignment is recorded in the newer entry above; resolve the
  remaining blockers before implementation. The Task Queue order remains unchanged.

### [DONE] repo-init — npm workspaces, tsconfig, module stubs
- Date: 2026-09-14
- What was done: Created `frontend/` and `backend/` workspaces with `package.json` and `tsconfig.json`; created all domain/infra/http stubs from `docs/ARCHITECTURE.md` section 5; `StoreCatalogPort` interface written in full.
- Verified by: `npm install && npm run typecheck --workspaces --if-present` — zero errors on Node v24 / npm 11.
- Files affected: `backend/package.json`, `backend/tsconfig.json`, `backend/src/**` (17 files), `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/src/**` (3 files), root `package.json` (engine range updated).
- Next step: [prisma-schema-draft] — first draft of `backend/prisma/schema.prisma`.

Entry format:

```
### [DONE] <task-id> — <short name>
- Date: <date>
- What was done: <1-2 sentences>
- Verified by: <which commands/tests confirmed the result>
- Files affected: <list of paths, not the whole diff>
- Next step (if any): <link to a new task in the queue>
```

---

## Context for Quick Orientation (do not edit as part of regular tasks)

- Team roles: **Option B** from `docs/03-team-roles.md` — two full-stack streams.
  Artem (participant 2) = Full-stack «Profile & Location» + Database owner.
- Checkpoints: M1 (working vertical slice) — end of Week 4; M2 (real
  integration demo) — end of Week 5; M3 (feature-complete MVP) — end of Week 7;
  M4 (code complete) — end of Week 9.
- Definition of Done for an individual task and for the project as a whole — see
  `docs/06-risks-demo-and-dod.md`, sections 5 and 6, mandatory to follow when closing
  any task from the `Task Queue`.
- Source of truth for business rules — `docs/COOKBOOK_CONSTRAINTS.md`; for contracts —
  `docs/API_CONTRACTS.md`; for system design — `docs/ARCHITECTURE.md`; for process and
  autonomy boundaries — `AGENTS.md`.
