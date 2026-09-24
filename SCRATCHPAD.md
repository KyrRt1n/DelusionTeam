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

Last updated: 2026-09-24.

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

### [BLOCKER] Catalog contract tests are not present
- Discovered: 2026-09-24, task constraint-validator-validate
- Symptom: `npm run test:contract --workspace=backend` exits with code 1 because
  `src/infra/catalog/__contract__` contains no test files.
- Already checked: `ConstraintValidator` does not depend on `CatalogPort`; its 10 backend
  tests and the workspace typecheck pass, so this does not block the current task.
- Proposed fallback: Add catalog adapter contract tests in the catalog integration task.
- Who decides: repository maintainer.

### [BLOCKER] Full verify cannot start lint
- Discovered: 2026-09-24, task constraint-validator-types
- Symptom: `npm run verify` stops during workspace lint because the `eslint` executable is unavailable.
- Already checked: `npm run typecheck --workspaces --if-present` and the focused
  `ConstraintValidator` backend tests pass with zero errors.
- Proposed fallback: Run `npm install` only after explicit human permission, then rerun `npm run verify`.
- Who decides: repository maintainer.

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

### [DONE] constraint-validator-validate — aggregate per-dish validation
- Date: 2026-09-24
- What was done: Added `ConstraintValidator.validate` to return a result for every draft
  dish, including safe dishes with an empty violations list. Validation combines appliance
  subset checks, fail-closed declared-allergen checks, and case-insensitive exclusion text
  matching.
- Verified by: `npm run test --workspace=backend` — 10 tests pass;
  `npm run typecheck --workspaces --if-present` — zero errors. `npm run verify` was run but
  cannot pass because of the separately recorded missing `eslint` executable and catalog
  contract tests.
- Files affected: `backend/src/domain/planning/ConstraintValidator.ts`,
  `backend/src/domain/planning/ConstraintValidator.test.ts`, `SCRATCHPAD.md`.
- Next step: Integrate the per-dish validation results in `MealPlanner` as a separate task.

### [DONE] constraint-validator-exclusions — case-insensitive substring match
- Date: 2026-09-24
- What was done: Added `ConstraintValidator.checkExclusions`, returning one `exclusion`
  violation when an ingredient canonical name contains a user exclusion, ignoring case.
  Substring matching follows the section 4 pseudocode and intentionally performs no
  additional linguistic normalization.
- Verified by: `npm run test --workspace=backend -- ConstraintValidator` — 9 tests pass;
  `npm run verify` attempted but remains blocked by the unavailable `eslint` executable
  recorded above.
- Files affected: `backend/src/domain/planning/ConstraintValidator.ts`,
  `backend/src/domain/planning/ConstraintValidator.test.ts`, `SCRATCHPAD.md`.
- Next step: Review the substring matching policy if product requirements later define
  word boundaries or canonical-name normalization.

### [DONE] constraint-validator-declared-allergens — fail-closed direct match
- Date: 2026-09-24
- What was done: Added `ConstraintValidator.checkDeclaredAllergens`, which returns one
  `allergen` violation when a dish declares any allergen from the user's constraints.
  Exclusion-name matching remains intentionally out of scope.
- Verified by: `npm run test --workspace=backend -- ConstraintValidator` — 6 tests pass;
  `npm run typecheck --workspaces --if-present` — zero errors; `npm run verify` attempted
  but blocked by the unavailable `eslint` executable recorded above.
- Files affected: `backend/src/domain/planning/ConstraintValidator.ts`,
  `backend/src/domain/planning/ConstraintValidator.test.ts`, `SCRATCHPAD.md`.
- Next step: Implement exclusion-name matching as a separate task.

### [DONE] constraint-validator-types — internal planning domain types
- Date: 2026-09-24
- What was done: Added pure TypeScript types for appliances, allergens, units, the minimal dish and meal-plan draft shapes, plan constraints, and validation violations. No runtime validation or HTTP types were added.
- Verified by: `npm run typecheck --workspace=backend` — zero errors; `npm run verify` attempted but blocked by the unavailable `eslint` executable recorded above.
- Files affected: `backend/src/domain/planning/types.ts`, `SCRATCHPAD.md`.
- Next step: Implement `ConstraintValidator` separately; it was intentionally not changed in this task.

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
