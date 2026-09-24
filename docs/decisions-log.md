# Cooksi Decisions Log

Archived completed entries from `SCRATCHPAD.md`. The active working file keeps only
the most recent decisions needed for current task orientation.

## Archived Decisions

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
