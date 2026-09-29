# Cooksi frontend

React UI for the Cooksi prototype. Run commands from the repository root:
`npm run dev --workspace=frontend`, `npm run test --workspace=frontend`,
`npm run build --workspace=frontend`. Run `npm run verify` before review.

## Module map

| Path | Responsibility |
| --- | --- |
| `src/main.tsx` | React, router, query client, and the single stylesheet entry |
| `src/App.tsx`, `src/app/routes.ts` | Page composition and route paths |
| `src/pages/`, `src/pages/plan/` | Screens and page-specific form state |
| `src/components/ui/` | Shared controls, dialogs, and focus handling |
| `src/components/layout/` | Header, footer, app shell, scroll restoration |
| `src/components/mealPlan/` | Shared dish cards and budget presentation |
| `src/components/flow/`, `src/components/system/` | Flow navigation and status UI |
| `src/features/` | Feature state, demo fixtures, validation, and API clients |
| `src/assets/images/` | Runtime assets; repository `design/` contains reference mockups |
| `src/styles/` | Existing global styles grouped by responsibility |

Keep tests beside the behavior they exercise. `App.test.tsx` covers route rendering
and navigation; pure state transitions have their own feature tests. Static markup
tests use `StaticRouter`; browser checks cover interactions and responsive layout.

## Styles

`src/index.css` is imported only by `main.tsx`. Its order preserves the original
cascade: `planDetails.css` (dish/replacement/cart/success), `account.css`
(saved plans/settings/profile/drawer), `foundation.css` (tokens/base/layout/home),
then `planning.css` (onboarding/results/shared flow controls).
Keep each group's responsive rules with that group. Add styles to the relevant
file instead of introducing global CSS imports inside page components.

## Integration boundary

Authentication uses `/api/auth/*` through `features/auth`. Settings and personal
parameters use `GET/PUT /api/preferences` through `features/preferences`. A 404
with `PROFILE_NOT_FOUND` shows first-profile creation; 401 asks for sign-in.
Budget settings are per day, matching the server contract. Nutrition override
needs complete macro targets and is not exposed as a single calorie field.

Plans, product replacements, and baskets still use demo data. Meal-plan state
lives for the mounted application session. A replacement preview changes the
basket only after Apply. External cart writes require explicit confirmation and
backend integration.
