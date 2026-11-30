# SCRATCHPAD.md — Shared Team Coordination

This tracked file contains only information that is useful to the whole team: shared
scope, shared tasks, and team-wide blockers. Before starting work, every agent reads
it in full. Detailed personal progress belongs in the ignored `PERSONAL_PROGRESS.md`
file and must not be copied here.

When a shared update is necessary, an agent must re-read this file immediately before
saving and carefully merge the targeted change rather than overwrite unrelated context.

Last updated: 2026-11-26.

---

## Current Focus

**Week 1 — "Shared Vision and Risk Verification" (see `docs/04-roadmap-10-weeks.md`).**

Goal of the week: turn the idea into an agreed, scoped MVP; stand up the repository
skeleton; confirm that the technical spike toward the "Silpo" MCP either works, or
produces a written, documented blocker by the end of the week.

Latest explicit user request: agree the Practical 3 specification. The human chose
existing base nutrition goals and calorie/macronutrient targets instead of undefined
protein ranking. Five other story inconsistencies now follow the approved rules.
The human separately chose manual settings saving, automatic saving of successful
plans with a simple history view, smaller/larger portion buttons with recalculation,
and explicitly selected labelled demo examples after catalog errors. These inherited
commitments are now covered by five added atomic stories (save/view plans are separate).
The Practical 3 overview section 8 and requirements sections 3–4 contain 27 stories and 65 Gherkin
scenarios, with all six old story inconsistencies resolved. Decisions and remaining
implementation-specific validation questions are in requirements section 4.7.
These are agreed specifications, not evidence of implementation or passing app tests.
The human-approved MVP ends at the shopping list; external-cart writes remain
Post-MVP. On 2026-10-15 the human removed store selection and address confirmation
from MVP, retaining the original drafts as Post-MVP. The journey now has five steps;
28 drafts are classified as 20 In Scope and 8 Out of Scope. US-2.1/US-2.2 and their
four scenarios are removed from the MVP specification; other story IDs are preserved.
Practical 3 overview and specification now live in `docs/requirements-and-scenarios/`;
the five prompts remain in root `prompts/` as explicitly requested. Root README links
to the folder; `docs/requirements.md` remains an assignment-path entry to the specification.
Coursework documentation only; the technical Task Queue stays unchanged.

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

1. **[docker-skeleton]** Add `docker-compose.yml` with `frontend`,
   `backend`, `postgres` services; `.env.example` with the variables `DATABASE_URL`,
   `CATALOG_PROVIDER=mock`, `LLM_API_KEY`, `LLM_BASE_URL`, `MCP_SERVER_URL`,
   `MCP_OAUTH_CLIENT_ID`.
   - Acceptance: `docker compose up --build` brings up three containers, `postgres`
     passes its healthcheck. This task requires explicit permission to change the Docker
     configuration per `AGENTS.md` item 1.2 — confirmed by the human within
     Week 1.

2. **[mcp-spike | done, in review]** Technical spike: connect to `https://mcp.silpo.ua/mcp` via
   Streamable HTTP, complete OAuth 2.1 + PKCE (test/sandbox credentials), call
   `tools/list`, call one read-only tool (e.g. a store-branch search) and
   log (without secrets) the raw shape of the response for comparison against the schema in
   `docs/ARCHITECTURE.md` section 2.
   - Acceptance: either a successful call with a saved (masked) example
     response in `docs/mcp-spike-notes.md`, or an entry in `Known Blockers` below with
     the exact reason for failure (401/domain unreachable/other error) no later than the end
     of Week 1.
   - Result (2026-11-21, Oleksandr): read-only calls succeeded with a personal Silpo
     account; raw responses in `backend/src/infra/catalog/__fixtures__/silpo/`, findings in
     `docs/silpo-mcp-spike.md`, proposal in `docs/adr/0009-silpo-account-linking.md`.
     Team decisions needed (Stage 1 of `docs/silpo-mcp-integration-plan.md`): delivery
     context source (search needs `branchId` + `deliveryType` + timeslot), port signature
     change (`slug`, `companyId`), Prisma token model, new endpoints and env variables.
     `silpo_add_or_update_cart_products` is deprecated by Silpo; the Safe-Write rule in
     `AGENTS.md`/`CLAUDE.md` names the old tool and needs a reviewed update.

4. **[prisma-schema-draft | in progress]** Create a first draft of `backend/prisma/schema.prisma`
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
     Preferences persistence and two-user API/DB isolation were verified against
     real PostgreSQL 18 on 2026-10-19 with signed synthetic-user sessions; the
     two-real-GitHub-account browser flow remains pending.
   - Follow-up plan requested by the Database owner:
     1. [done] Align `UserPreferences` persistence fields with `docs/API_CONTRACTS.md` and
        revalidate the Prisma draft (no migration).
     2. [done] Add the Zod profile boundary and a tested `ProfileService` independent of
        HTTP/Prisma.
     3. [done in code] Connect GET/PUT preferences routes to Prisma and GitHub session
        identity; live DB/API verification passed 2026-10-19; browser OAuth check pending.
   - 2026-09-25 scope update authorized by Artem: implement the repository and routes now,
     with an injectable authenticated-user resolver and fail-closed 401 behavior until auth
     exists. Subsequent update: Artem authorized Cooksi OAuth; GitHub chosen for the
     course prototype. Small steps: (1) Prisma mapping/repository tests and preferences API,
     (2) GitHub OAuth flow and local session, (3) checks and documentation. Migration follows
     schema review and local PostgreSQL availability.

---

## Known Blockers

### [BLOCKER] Catalog context after removing store selection from MVP
- Discovered: 2026-10-15, human-approved Practical 3 scope update.
- Store selection and address confirmation are Post-MVP; catalog matching still
  uses branch context in the existing port/API design. A technical decision is
  needed on how that context is obtained without a user selecting a store.
- No default branch, global price/availability guarantee, API or data-model change
  is introduced by the coursework update. Resolve before implementing live matching.
- Who decides: Product and the Catalog/Platform owners.

### [RESOLVED] Repository verification baseline is incomplete
- Resolution (2026-11-21): `catalogPort.contract.test.ts` (commit f30a905) fills the
  contract suite; after `npm install` and `db:generate`, full `npm run verify` passes
  (frontend 356, backend 87, contract 5 tests). The suite covers only the mock adapter
  until `SilpoMcpAdapter` exists.
- Discovered: 2026-09-23, task prisma-schema-draft
- Symptom: the adapter contract command has no test files; full `npm run verify`
  stops at that command. The earlier local ESLint issue is resolved on this machine.
- Already checked (2026-09-27): frontend tests now exist and pass; backend unit tests,
  both workspace typechecks, and frontend production build pass. The adapter
  contract command independently reports “No test files found”.
- Latest check (2026-10-10): lint, both typechecks, 336 frontend tests and 34 backend
  tests pass after Prisma Client generation. Contract tests still report no files.
- Proposed fallback: add real adapter contract tests as a Platform/QA task.
  Do not treat an empty suite as success.
- Who decides: Platform/QA engineer (Ображей Олександр Валерійович).

### [BLOCKER, partially resolved] Two-account browser OAuth verification remains
- Discovered: 2026-09-25, task prisma-schema-draft/profile persistence
- Remaining symptom: the two-real-GitHub-account browser flow has not been checked
  on the restored system. API/DB isolation is verified with signed synthetic-user sessions.
- Verified 2026-10-19: PostgreSQL 18 running; both existing migrations applied to cooksi.
  Real preferences routes/service/Prisma repository persist settings across a new
  app/client connection and isolate two users, including body/query userId spoofing.
  Invalid writes and missing/forged sessions are rejected; synthetic rows cleaned up.
- Already checked: local PostgreSQL 16 is running; the `cooksi` connection succeeded.
  Prisma created and applied `20260925104907_initial_schema`, committed as `111fdfa`.
  GitHub OAuth completed successfully, and `/api/auth/me` returned 200 with the
  persisted user. Client generation, lint, typecheck, backend build, and ten backend
  tests pass. The frontend now handles GET/PUT preferences and first-profile 404
  in code; a live signed-in frontend round-trip still needs verification.
- Current machine (2026-09-28): With the user's explicit approval, PostgreSQL 16
  was installed locally, `cooksi` was created, `DATABASE_URL` was added only to
  the ignored `backend/.env`, and the existing migration was applied. The DB
  connection and schema are verified; live GitHub callback, saved preferences,
  and two-account isolation still need browser verification. The backend must
  stay running for `/api/auth/me` to work.
- Next check: exercise two real GitHub accounts in the browser without exposing
  secrets or changing another participant's frontend.
- Who decides: Artem (Database owner).

### [BLOCKER, partially resolved] Profile exclusions contract differs from backend validation
- Discovered: 2026-09-27, frontend preferences integration
- Remaining symptom: `docs/API_CONTRACTS.md` omits `exclusions` in
  `UserProfileSchema`, while `backend/src/http/schemas/preferences.ts` requires it.
- Resolved 2026-10-18: Artem explicitly chose `lactose`; API documentation,
  business rules, decision record and acceptance scenarios now use that value,
  matching the existing backend/frontend value. The former umbrella milk rule is superseded.
- Artem also removed store selection and its test task from his old personal
  TODO list to follow the approved Post-MVP boundary; technical Task Queue unchanged.
- Proposed fallback: the Profile/API owners agree on exclusions and align
  documentation and backend in a separate reviewed task.
- Who decides: Artem (Profile/Database owner) and Product/UX owner.

The technical MCP blocker, if it appears during `[mcp-spike]`, must be recorded here
using the format below.

### [RESOLVED locally] ESLint executable is absent from the local installation
- Discovered: 2026-09-22, task ui-design-brief
- Symptom: `npm run verify` stops during lint with `sh: eslint: command not found` in both workspaces.
- Already checked (2026-09-27): root `package.json` declares ESLint and `.eslintrc.cjs` exists; the installed executable is missing. This is an installation issue, not an undeclared dependency.
- Update 2026-10-26: root cause was a stale `package-lock.json` without `eslint`; a plain `npm install` refreshed it and `npm run lint` now passes in both workspaces. Only `test:contract` (empty suite) still stops `npm run verify`.
- Proposed fallback: Platform/QA restores the declared development dependencies and reruns `npm run verify`; no tooling or dependencies were changed in the frontend audit.
- Resolution verified (2026-10-10): both workspace lint commands pass on this
  machine. The scope-documentation task did not install or upgrade dependencies.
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

### [DONE] codex-env-hook — protect dotenv files in Codex
- Date: 2026-11-26.
- What was done: Added a project `PreToolUse` hook to reject supported tool calls that directly name `.env`, its variants, or files ending in `.env` at any depth. The `.env.example` template remains available. The hook checks tool input and does not provide OS-level isolation.
- Verified by: `npm run verify` and both Codex hook test files.
- Next step: Review and trust the project hook in Codex before using it.

### [DONE] codex-menu-creation — ready recipes and local completion
- Date: 2026-11-26
- What was done: The normal create-plan endpoint checks ready templates and confirmed recipes in the main database against the selected branch and package budget. The mock catalog can then fill missing slots through Codex CLI with one duplicate-only retry. Linked Silpo uses ready recipes and its live catalog. Saved menus retain dish sources and Codex attempt outcomes.
- Verified by: `npm run verify` and all three menu compositions in Edge against local PostgreSQL, including opening each plan from history. The prior recipe database remains readable.
- Files affected: meal-plan backend and UI, Codex configuration, and [local generation documentation](docs/codex-menu-generation.md).

### [DONE] risk-register-seed — living risk register
- Date: 2026-11-21
- What was done: Added `docs/risk-register.md` with all 11 risks from
  `docs/06-risks-demo-and-dod.md`, plus status and last-review-date fields; risks 1–2
  re-reviewed against the MCP spike and the Post-MVP store-selection decision. Linked from README.
- Verified by: row-by-row comparison with the source table; `npm run verify`.
- Files affected: `docs/risk-register.md`, `README.md`, `SCRATCHPAD.md`.
- Next step: owners review their risks at each weekly review.

### [DONE] practical4-architecture-skeleton — digest, ADRs, contracts, AI rules, skeleton
- Date: 2026-10-26
- What was done: Added `docs/requirements-digest.md`, `docs/adr/` (8 ADRs),
  `docs/technical-contracts.md`, root `CLAUDE.md`, prompts `4.1`–`4.4`, `backend/.env.example`,
  `npm run setup`, `scripts/dev.mjs` (root `npm run dev` now starts both servers) and the
  README quick start. `GET /api/health` now returns `{status, provider, db}` per the contract.
  Aligned with the practice 3 MVP boundary (cart write and store selection are Post-MVP). Newly found gaps (G-1…G-14, e.g. `milk`/`lactose` mismatch, missing plan-level schema fields,
  no error codes for plan-not-found/CartConflict) are listed in the digest, section 6.2; none
  were changed in code or public contracts.
- Verified by: `npm run setup`, `npm run lint`, `npm run typecheck`, backend 37/37 and
  frontend 336/336 tests; live `npm run dev` with `/api/health` through backend and the Vite proxy.
- Files affected: `docs/requirements-digest.md`, `docs/adr/**`, `docs/technical-contracts.md`,
  `CLAUDE.md`, `prompts/4.*`, `README.md`, `package.json`, `package-lock.json`, `scripts/dev.mjs`,
  `backend/.env.example`, `backend/src/app.ts`, `backend/src/http/routes/health.ts` (+ test).
- Next step: team review of gaps G-1…G-14; `docker-skeleton`; adapter contract tests.

### [PREPARED] practical3-scope — shopping-list MVP
- Date: 2026-10-10.
- Human-approved boundary: MVP ends at the shopping list; external-cart writes
  are Post-MVP. Their future Safe-Write design is retained, not implemented here.
- Classified all 28 existing drafts: 22 In Scope, 6 Out of Scope. Mandatory
  nutrition sources, composition warnings, automatic replacements and leftovers
  were promoted from draft improvements to align with existing business rules.
- Minimum story boundaries and reasons are in `docs/requirements.md`; final
  decomposition and acceptance criteria remain the next course steps. Team review
  of the classification is pending. No API, formula, infrastructure or queue changes.
- Validation: all 28 draft IDs classified once, document links and whitespace
  checked; application lint/typechecks and 370 tests pass. Full verify retains the
  already documented missing adapter-contract-suite blocker.

### [DONE] account-avatar — approved account persistence
- Date: 2026-10-05.
- Human explicitly approved User.avatarId, a generated migration, and
  PUT /api/account/avatar. The avatar is assigned randomly once and can be changed
  from Personal Profile with immediate saving; UUID and preferences stay separate.
- Generated/applied locally: 20261004225539_account_avatar. A shared database needs
  the existing db:migrate and db:generate backend scripts after deployment.
- Validated: 34 backend tests including owner isolation with signed test sessions;
  real Chrome account retains choices after reload. Two live GitHub accounts were
  not exercised. Existing missing ESLint still prevents the full verify suite.

### [PREPARED] practical2-follow-up — audience hypotheses and value map
- Date: 2026-10-02
- User-authorized scope: clarify the second persona, add a third hypothesis and
  complete the documentation items due in the supplied meeting follow-up.
- Shared outcome: three distinct primary motives, per-persona value propositions,
  function-to-pain/gain links, shared priorities, capability status and three prompts.
- Pending: team review, interviews and confirmation of external submission.
- No technical Task Queue, API, business-rule or infrastructure changes.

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
