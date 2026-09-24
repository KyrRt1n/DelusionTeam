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

Last updated: 2026-09-24 (frontend asset optimization started).

---

## Current Focus

**Week 1 — "Shared Vision and Risk Verification" (see `docs/04-roadmap-10-weeks.md`).**

Goal of the week: turn the idea into an agreed, scoped MVP; stand up the repository
skeleton; confirm that the technical spike toward the "Silpo" MCP either works, or
produces a written, documented blocker by the end of the week.

Active subtask right now: **frontend-asset-optimization**. Replace the two heavy PNG
food assets used by the frontend with compressed WebP equivalents and update imports.
Persistence, mock API work, frontend API contracts, and backend/catalog behavior remain
explicitly out of scope.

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

2. **[mcp-spike]** Technical spike: connect to `https://mcp.silpo.ua/mcp` via
   Streamable HTTP, complete OAuth 2.1 + PKCE (test/sandbox credentials), call
   `tools/list`, call one read-only tool (e.g. a store-branch search) and
   log (without secrets) the raw shape of the response for comparison against the schema in
   `docs/ARCHITECTURE.md` section 2.
   - Acceptance: either a successful call with a saved (masked) example
     response in `docs/mcp-spike-notes.md`, or an entry in `Known Blockers` below with
     the exact reason for failure (401/domain unreachable/other error) no later than the end
     of Week 1.

3. **[prisma-schema-draft]** Create a first draft of `backend/prisma/schema.prisma`
   based on the data model from `docs/02-architecture-and-mvp.md` section 6 (`User`,
   `UserPreferences`, `StoreSelection`, `MealPlan`, `Meal`, `Ingredient`,
   `ProductMatch`, `AiRun`), without a migration — schema only, for review.
   - Acceptance: `npx prisma validate` passes; PR with the schema up for review, the migration
     is created as a separate task after approval (see `AGENTS.md` item 1.2).

4. **[risk-register-seed]** Copy the risk register from `docs/06-risks-demo-and-dod.md`
   into the repository's `docs/risk-register.md` as a living document (with a "status" field and
   "date last reviewed" field for each risk), so that it gets updated over the course of
   sprints instead of staying only in the original project documentation.
   - Acceptance: the file is created, contains all 11 risks from the original table,
     plus two new empty fields per risk.

5. **[frontend-asset-optimization | in progress]** Convert the two heavy food PNGs used
   by the frontend to compressed WebP and update all runtime imports.
   - Acceptance: visuals remain usable, both assets are materially smaller, no runtime
     import references the heavy PNGs, frontend typecheck and tests pass, and the result
     is committed separately with a UI-scoped commit message.

---

## Known Blockers

_(empty at the start of Sprint 1 — the first entry will appear as a result of the
[mcp-spike] task, if OAuth/sandbox access to `https://mcp.silpo.ua/mcp` turns out to be
unavailable by the end of Week 1. If such a blocker arises, the roadmap assumes
using `MockCatalogAdapter` as the primary path for this week's demo, without
stopping the rest of the task queue.)_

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

### [DONE] frontend-ui-components — reusable actions, fields, dish cards, and modals
- Date: 2026-09-24
- What was done: Added typed shared `Button`/`ButtonLink`, `InputField`, `DishCard`, and `ConfirmationModal` components. Replaced all manually styled primary, secondary, text, and danger actions across the pages, consolidated validated inputs, results cards, and both confirmation dialogs without changing routes or frontend-only data flow.
- Verified by: visually reviewed result cards, the 390 px profile form, and both modal uses in the browser; `npm run typecheck --workspace=frontend` and `npm run test --workspace=frontend` (33/33) pass. `npm run verify` still stops at the known missing-ESLint blocker.
- Files affected: `frontend/src/components/ui/**`, `frontend/src/components/mealPlan/DishCard.tsx`, `frontend/src/components/flow/FlowNavigation.tsx`, affected files under `frontend/src/pages/**`, and `SCRATCHPAD.md`.
- Next step: optimize the two heavy runtime food assets as a separate commit.

### [DONE] frontend-responsive-pass — aligned mobile, tablet, and desktop layouts
- Date: 2026-09-24
- What was done: Audited every frontend route at 390 × 844, 768 × 1024, and 1440 × 1000. Standardized mobile/tablet side gutters at 16 px, fixed secondary-link button sizing, kept settings content before its summary on narrow screens, and collapsed wide heading rows before they became cramped.
- Verified by: automated browser measurements across 17 routes and three viewport classes found no horizontal overflow; visually reviewed representative home, onboarding, results, dish, cart, saved-plan, modal, settings, profile, replacement, and system-state screens. `npm run typecheck --workspace=frontend` and `npm run test --workspace=frontend` (29/29) pass; `npm run verify` still stops at the known missing-ESLint blocker.
- Files affected: `frontend/src/index.css`, `frontend/src/secondary.css`, `frontend/src/completion.css`, and `SCRATCHPAD.md`.
- Next step: extract approved repeated UI primitives as a separate commit.

### [DONE] frontend-flow-validation — complete navigation and client-side validation
- Date: 2026-09-24
- What was done: Removed the remaining frontend navigation dead ends, made store search interactive, and connected final demo actions to existing routes. Added pure, tested validation for onboarding conditions, settings, exclusions, and personal parameters with inline alerts, contract-aligned ranges, and focus on the first invalid field; persistence and API work were intentionally not started.
- Verified by: exercised invalid submissions for onboarding, settings, and profile in the browser, including focus and route blocking; `npm run typecheck --workspace=frontend`, `npm run test --workspace=frontend` (29/29), and `npm run build --workspace=frontend` pass. `npm run verify` was attempted and still stops at the known missing-ESLint blocker.
- Files affected: `frontend/src/App.test.tsx`, `frontend/src/components/flow/FlowNavigation.tsx`, `frontend/src/features/mealPlan/validation.*`, `frontend/src/features/preferences/validation.*`, `frontend/src/pages/HomePage.tsx`, `frontend/src/pages/SettingsPage.tsx`, `frontend/src/pages/PersonalProfilePage.tsx`, `frontend/src/pages/plan/ConditionsPage.tsx`, `frontend/src/pages/plan/StoreSelectionPage.tsx`, `frontend/src/pages/plan/SecondDishPage.tsx`, `frontend/src/pages/plan/SuccessPage.tsx`, and `SCRATCHPAD.md`.
- Next step: wait for explicit approval before starting persistence (`localStorage`) or mock API work.

### [DONE] frontend-secondary-pages — history, settings, second dish, and navigation
- Date: 2026-09-24
- What was done: Reviewed all 14 new Stitch desktop/mobile frames and implemented connected routes for previous plans, saved-plan details and delete confirmation, settings, personal parameters, the tuna-omelette dish, and a reusable system-state library. Added responsive desktop/mobile navigation; every visible primary action now has a route, disabled state, or explicit frontend-demo response.
- Verified by: visually reviewed every Stitch frame and the implemented desktop routes in the browser, including navigation, saved plan, settings, and delete dialog; `npm run typecheck --workspace=frontend`, `npm run test --workspace=frontend` (22/22), and `npm run build --workspace=frontend` pass. `npm run verify` was attempted and still stops at the known missing-ESLint blocker.
- Files affected: `design/stitch/cooksi-v1/12_*` through `17_*`, `frontend/src/App.tsx`, `frontend/src/App.test.tsx`, `frontend/src/app/routes.ts`, `frontend/src/components/layout/AppHeader.tsx`, `frontend/src/components/system/**`, `frontend/src/features/preferences/**`, `frontend/src/features/savedPlans/**`, `frontend/src/features/mealPlan/demoData.ts`, `frontend/src/pages/**`, `frontend/src/index.css`, `frontend/src/secondary.css`, and `SCRATCHPAD.md`.
- Next step: define backend response contracts and replace isolated demo state with API data only when the corresponding backend/catalog tasks are ready.

### [DONE] frontend-route-structure — pages, shared state, and readable URLs
- Date: 2026-09-23
- What was done: Split the eleven-screen prototype into focused `pages`, shared layout/flow components, typed feature state, centralized demo data, and explicit React Router routes. Preserved selections and product replacement across navigation and removed the two superseded monolithic demo components.
- Verified by: manually completed the full home-to-success route sequence in the browser, including the 201.90 грн replacement total and consent gate; `npm run typecheck --workspace=frontend`, `npm run test --workspace=frontend` (14/14), and `npm run build --workspace=frontend` pass. `npm run verify` was attempted and still stops at the known missing-ESLint blocker.
- Files affected: `frontend/src/App.tsx`, `frontend/src/App.test.tsx`, `frontend/src/app/**`, `frontend/src/components/**`, `frontend/src/features/mealPlan/**`, `frontend/src/pages/**`, `frontend/src/index.css`, removed `frontend/src/DemoFlow.tsx` and `frontend/src/DemoPlanCompletion.tsx`, and `SCRATCHPAD.md`.
- Next step: after the human confirms the new Stitch export is complete, review those untracked design folders and implement the secondary pages/navigation as a separate frontend task.

### [DONE] frontend-plan-to-cart — remaining core Stitch screens
- Date: 2026-09-23
- What was done: Added connected dish details, product/package math, product replacement, consent-gated cart review, and full/partial success screens. Corrected the prototype arithmetic to 216.40 грн before replacement and 201.90 грн after the 14.50 грн saving; all external actions are visibly demo-only and perform no writes.
- Verified by: completed the full results-to-success sequence in the browser, including replacement, disabled/enabled confirmation, and partial success; reviewed desktop and 390 × 844 layouts; `npm run typecheck --workspace=frontend`, `npm run test --workspace=frontend` (13/13), and `npm run build --workspace=frontend` pass. `npm run verify` stops only at the known missing-ESLint blocker.
- Files affected: `frontend/src/DemoFlow.tsx`, `frontend/src/DemoPlanCompletion.tsx`, `frontend/src/completion.css`, `frontend/src/App.test.tsx`, `SCRATCHPAD.md`.
- Next step: define backend response contracts for these screens before replacing demo data with API data.

### [DONE] frontend-demo-flow — connected onboarding and demo results
- Date: 2026-09-23
- What was done: Added a stateful six-screen walkthrough covering store selection, kitchen/budget, goals/restrictions, review, understandable demo planning, and two deterministic meal results. Selections survive back/edit navigation; catalog, price, availability, and nutrition examples are explicitly marked as demo data.
- Verified by: manually completed the full sequence in the browser and reviewed responsive layouts; `npm run typecheck --workspace=frontend`, `npm run test --workspace=frontend` (8/8), and `npm run build --workspace=frontend` pass. `npm run verify` was attempted and stops only at the known missing-ESLint blocker.
- Files affected: `frontend/src/App.tsx`, `frontend/src/DemoFlow.tsx`, `frontend/src/index.css`, `frontend/src/App.test.tsx`, `SCRATCHPAD.md`, and the two referenced Stitch food images.
- Next step: connect the demo flow to real routes/API contracts only after the corresponding backend/catalog tasks are ready.

### [DONE] frontend-visual-foundation — responsive Cooksi welcome screen
- Date: 2026-09-23
- What was done: Replaced the frontend placeholder with the approved mint/cream responsive welcome screen, shared visual tokens, semantic navigation and controls, local food imagery, accessible focus/reduced-motion behavior, and truthful demo-catalog wording. Added a regression test that rejects unsupported live MCP/token claims.
- Verified by: desktop and 390 × 844 mobile browser review; `npm run typecheck --workspace=frontend`, `npm run test --workspace=frontend` (1/1), and `npm run build --workspace=frontend` pass. `npm run verify` was also attempted and is blocked only by the missing ESLint dependency recorded above.
- Files affected: `frontend/src/App.tsx`, `frontend/src/index.css`, `frontend/src/App.test.tsx`, `frontend/src/vite-env.d.ts`, `SCRATCHPAD.md`.
- Next step: implement the onboarding/store-selection screen as a separate small frontend task after the lint-tooling decision.

### [DONE] ui-design-brief — Google Stitch visual specification
- Date: 2026-09-22
- What was done: Created a paste-ready responsive design brief covering the Cooksi design system, pastel mint/beige palette, Ukrainian UI copy, eleven core screens, system states, accessibility, and the safe cart confirmation flow.
- Verified by: manual structure/content review; `npm run verify` was attempted but lint could not start because local ESLint dependencies are unavailable.
- Files affected: `docs/07-ui-design-brief-google-stitch.md`, `SCRATCHPAD.md`.
- Next step: generate the prototype in Google Stitch and return the Figma/code/screens export for frontend implementation.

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
