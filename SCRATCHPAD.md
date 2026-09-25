# SCRATCHPAD.md — Shared Team Coordination

This tracked file contains only information that is useful to the whole team: shared
scope, shared tasks, and team-wide blockers. Before starting work, every agent reads
it in full. Detailed personal progress belongs in the ignored `PERSONAL_PROGRESS.md`
file and must not be copied here.

When a shared update is necessary, an agent must re-read this file immediately before
saving and carefully merge the targeted change rather than overwrite unrelated context.

Last updated: 2026-09-26 (personal frontend progress moved to an ignored local log).

---

## Current Focus

**Week 1 — "Shared Vision and Risk Verification" (see `docs/04-roadmap-10-weeks.md`).**

Goal of the week: turn the idea into an agreed, scoped MVP; stand up the repository
skeleton; confirm that the technical spike toward the "Silpo" MCP either works, or
produces a written, documented blocker by the end of the week.

Shared technical work remains limited to the queued tasks below. Product/frontend
progress is maintained by its owner in `PERSONAL_PROGRESS.md`; CSS decomposition,
persistence, mock API work, frontend API contracts, and backend/catalog behavior are
not implicitly approved by this file.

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

### [SHARED] Personal work logs are local and ignored
- Date: 2026-09-26
- Decision: detailed frontend progress, completed-task notes, and local-only limitations were moved to `PERSONAL_PROGRESS.md`, which is ignored by Git.
- Shared rule: keep this section for decisions that change team scope, cross-team work, architecture, or shared delivery status.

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
