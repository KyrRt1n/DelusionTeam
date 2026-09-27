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

Authentication uses the existing `/api/auth/*` endpoints through `features/auth`.
Preferences, plans, product replacements, and baskets remain demonstrations;
their screens do not call the preferences, catalog, planning, or cart APIs.
Page-local settings reset on navigation; meal-plan state lives for the mounted
application session. A replacement preview changes the basket only after Apply.
External writes require explicit confirmation and backend integration.
