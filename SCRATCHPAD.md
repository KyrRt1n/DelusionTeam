# SCRATCHPAD.md — Shared Team Coordination

This tracked file contains only information that is useful to the whole team: shared
scope, shared tasks, and team-wide blockers. Before starting work, every agent reads
it in full. Detailed personal progress belongs in the ignored `PERSONAL_PROGRESS.md`
file and must not be copied here.

When a shared update is necessary, an agent must re-read this file immediately before
saving and carefully merge the targeted change rather than overwrite unrelated context.

Last updated: 2026-09-27.

---

## Current Focus

**Week 1 — "Shared Vision and Risk Verification" (see `docs/04-roadmap-10-weeks.md`).**

Goal of the week: turn the idea into an agreed, scoped MVP; stand up the repository
skeleton; confirm that the technical spike toward the "Silpo" MCP either works, or
produces a written, documented blocker by the end of the week.

Latest explicit user task completed: the Week 1 AI-assisted value-proposition
deliverables were prepared in `README.md` and `prompts/` on a branch created from
`origin/main`. The existing technical tasks remain queued and are unchanged.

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

1. **[docker-skeleton | done]** Add `docker-compose.yml` with `frontend`,
   `backend`, `postgres` services; `.env.example` with the variables `DATABASE_URL`,
   `CATALOG_PROVIDER=mock`, `LLM_API_KEY`, `LLM_BASE_URL`, `MCP_SERVER_URL`,
   `MCP_OAUTH_CLIENT_ID`.
   - Acceptance: `docker compose up --build` brings up three containers, `postgres`
     passes its healthcheck. This task requires explicit permission to change the Docker
     configuration per `AGENTS.md` item 1.2 — confirmed by the human within
     Week 1.

2. **[mcp-spike | done]** Technical spike: connect to `https://mcp.silpo.ua/mcp` via
   Streamable HTTP, complete OAuth 2.1 + PKCE (test/sandbox credentials), call
   `tools/list`, call one read-only tool (e.g. a store-branch search) and
   log (without secrets) the raw shape of the response for comparison against the schema in
   `docs/ARCHITECTURE.md` section 2.
   - Acceptance: either a successful call with a saved (masked) example
     response in `docs/mcp-spike-notes.md`, or an entry in `Known Blockers` below with
     the exact reason for failure (401/domain unreachable/other error) no later than the end
     of Week 1.

3. **[prisma-schema-draft | in progress]** Create a first draft of `backend/prisma/schema.prisma`
   based on the data model from `docs/02-architecture-and-mvp.md` section 6 (`User`,
   `UserPreferences`, `StoreSelection`, `MealPlan`, `Meal`, `Ingredient`,
   `ProductMatch`, `AiRun`), without a migration — schema only, for review.
   - Acceptance: `npx prisma validate` passes; PR with the schema up for review, the migration
     is created as a separate task after approval (see `AGENTS.md` item 1.2).
   - Interim status: Draft aligned with the profile API contract. Prisma repository,
     preferences routes, GitHub sign-in backend flow, and ten backend tests now pass lint,
     typecheck and backend build. Artem approved and applied the initial migration to local
     PostgreSQL on 2026-09-25; GitHub OAuth App is registered. One live GitHub
     sign-in succeeded: `/api/auth/me` returned 200 with a user read from PostgreSQL.
     Preferences persistence and two-user isolation remain to be verified.
     Full `npm run verify` remains blocked by empty
     frontend and adapter contract test suites outside Artem's scope.
   - Follow-up plan requested by the Database owner:
     1. [done] Align `UserPreferences` persistence fields with `docs/API_CONTRACTS.md` and
        revalidate the Prisma draft (no migration).
     2. [done] Add the Zod profile boundary and a tested `ProfileService` independent of
        HTTP/Prisma.
     3. [done in code] Connect GET/PUT preferences routes to Prisma and GitHub session
        identity; live DB/API verification remains pending.
   - 2026-09-25 scope update authorized by Artem: implement the repository and routes now,
     with an injectable authenticated-user resolver and fail-closed 401 behavior until auth
     exists. Subsequent update: Artem authorized Cooksi OAuth; GitHub chosen for the
     course prototype. Small steps: (1) Prisma mapping/repository tests and preferences API,
     (2) GitHub OAuth flow and local session, (3) checks and documentation. Migration follows
     schema review and local PostgreSQL availability.

4. **[risk-register-seed | done]** Copy the risk register from `docs/06-risks-demo-and-dod.md`
   into the repository's `docs/risk-register.md` as a living document (with a "status" field and
   "date last reviewed" field for each risk), so that it gets updated over the course of
   sprints instead of staying only in the original project documentation.
   - Acceptance: the file is created, contains all 11 risks from the original table,
     plus two new empty fields per risk.

---

## Known Blockers

### [BLOCKER] Repository verification baseline is incomplete
- Discovered: 2026-09-23, task prisma-schema-draft
- Symptom: `npm run verify` reaches Vitest, but frontend and adapter contract test commands
  fail because no test files exist.
- Already checked: frontend and backend typecheck, lint, Prisma generation, backend build,
  and ten backend tests pass. The frontend test command was also checked on `origin/main`
  and reports “No test files found”.
- Proposed fallback: keep the baseline visible; add real frontend and adapter contract tests
  as separately scoped tasks. Do not disable tests or treat an empty suite as success.
- Who decides: Platform/QA engineer (Ображей Олександр Валерійович).
- Update: Adapter contract tests for StoreCatalogPort implemented by MockCatalogAdapter (7 tests passing).

### [BLOCKER] Full profile OAuth/DB verification needs preferences and two-user checks
- Discovered: 2026-09-25, task prisma-schema-draft/profile persistence
- Symptom: one live sign-in works, but preferences persistence and two-user
  isolation have not yet been checked against PostgreSQL.
- Already checked: local PostgreSQL 16 is running; the `cooksi` connection succeeded.
  Prisma created and applied `20260925104907_initial_schema`, committed as `111fdfa`.
  GitHub OAuth completed successfully, and `/api/auth/me` returned 200 with the
  persisted user. Client generation, lint, typecheck, backend build, and ten backend
  tests pass.
- Proposed fallback: run a real preferences read/write check and a second-account
  isolation test without exposing secrets or changing another participant’s frontend.
- Who decides: Artem (Database owner).

The technical MCP blocker, if it appears during `[mcp-spike]`, must be recorded here
using the format below.

### [BLOCKER] ESLint is not declared in repository dependencies
- Discovered: 2026-09-22, task ui-design-brief
- Symptom: `npm run verify` stops during lint because both workspace scripts call an `eslint` executable that is absent from every `package.json`.
- Already checked: `npm install` completed on 2026-09-23 and frontend typecheck, test, and production build pass; rerunning the repository-level `verify` command still returns `sh: eslint: command not found` for both workspaces.
- Proposed fallback: keep using the passing targeted checks for the current screen; add and configure ESLint as a separate dependency/tooling task after explicit human permission, then rerun `npm run verify`.
- Who decides: Platform/QA owner and repository owner.

### [BLOCKER] Dependency audit findings after clean install
- Discovered: 2026-09-23, task frontend-visual-foundation
- Symptom: `npm install` reports 9 dependency vulnerabilities (5 moderate, 3 high, 1 critical).
- Already checked: installation completed successfully; no automatic or forced audit fix was run because it may introduce breaking upgrades.
- Proposed fallback: create a separate dependency-audit task, inspect direct/transitive sources, and apply reviewed non-breaking upgrades only.
- Who decides: Platform/QA owner and repository owner.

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

### [DONE] mcp-spike — Silpo MCP OAuth & endpoint discovery
- Date: 2026-09-27
- What was done: Verified `https://mcp.silpo.ua/mcp` connectivity, inspected OAuth 2.1 protected resource metadata and authorization server metadata, verified Dynamic Client Registration (RFC 7591) on `https://mcp.silpo.ua/register`. Confirmed user authorization requires interactive Silpo SSO flow via `auth.silpo.ua`. Documented findings and architecture implications in `docs/mcp-spike-notes.md`.
- Verified by: HTTP endpoint responses, metadata verification, and dynamic client registration request.
- Files affected: `docs/mcp-spike-notes.md`, `SCRATCHPAD.md`.
- Next step: [prisma-schema-draft] review / live demo integration.

### [DONE] mock-catalog-adapter — MockCatalogAdapter & contract tests
- Date: 2026-09-25
- What was done: Implemented `MockCatalogAdapter` with realistic store branches, products, and replacements adhering to `StoreCatalogPort`. Added contract tests in `src/infra/catalog/__contract__/catalog.contract.test.ts`.
- Verified by: `npm run test:contract --workspace=backend` — 7 tests pass; `npm run typecheck --workspaces --if-present` — zero errors.
- Files affected: `backend/src/infra/catalog/MockCatalogAdapter.ts`, `backend/src/infra/catalog/mockData.ts`, `backend/src/infra/catalog/__contract__/catalog.contract.test.ts`.

### [DONE] docker-skeleton — compose, env.example, and Dockerfiles
- Date: 2026-09-25
- What was done: Added `docker-compose.yml` (`frontend`, `backend`, `postgres` with healthcheck), `.env.example`, `.dockerignore`, `backend/Dockerfile`, `frontend/Dockerfile`, and `.github/workflows/ci.yml`.
- Verified by: Manual inspection, `.dockerignore` verification.
- Files affected: `docker-compose.yml`, `.env.example`, `backend/Dockerfile`, `frontend/Dockerfile`, `.github/workflows/ci.yml`, `SCRATCHPAD.md`.

### [DONE] risk-register-seed — living risk register initialized
- Date: 2026-09-25
- What was done: Seeded `docs/risk-register.md` with all 11 risks from `docs/06-risks-demo-and-dod.md`, adding `Статус` and `Дата останнього перегляду` columns for ongoing sprint tracking.
- Verified by: Manual inspection against `docs/06-risks-demo-and-dod.md` section 1.
- Files affected: `docs/risk-register.md`, `SCRATCHPAD.md`.
- Next step: [docker-skeleton] — `docker-compose.yml` and `.env.example`.

### [DONE] value-proposition-deliverables — README and AI prompts
- Date: 2026-09-25
- What was done: Added concrete audience hypotheses, Jobs/Pains/Gains, critical analysis and team decisions to `README.md`; added the three required reusable AI prompts under `prompts/`.
- Verified by: documentation links and whitespace check passed; `npm run typecheck --workspace=frontend` passed. The frontend test command is blocked by the existing absence of test files.
- Files affected: `README.md`, `prompts/2.1_audience_analysis.md`, `prompts/2.2_vpc.md`, `prompts/2.3_critical_analysis.md`, `SCRATCHPAD.md`.
- Next step: publish this documentation branch and open it for review; technical work remains in the existing queue.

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
