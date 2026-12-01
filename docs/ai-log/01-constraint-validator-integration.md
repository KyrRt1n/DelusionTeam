# AI interaction: Інтеграція ConstraintValidator у MealPlanner

- Date: 2026-11-25
- Author: DelusionTeam (Backend / AI)
- SDLC stage: Coding & Testing
- Tool/model: Codex CLI / Antigravity
- Task and context supplied: Адаптувати `ConstraintValidator` з гілки `edb1673` до актуального `RecipeTemplate` та підключити його до `MealPlanner` без розширення наявного словника.
- Prompt summary or link to transcript: Локальний запит на адаптацію валідатора з урахуванням `hasDirectConflict` для перевірки алергенів, техніки, часу та виключень (див. `PERSONAL_PROGRESS.md`, запис за 2026-11-25).
- Output used: Інтеграція `ConstraintValidator` у `MealPlanner`, перевірка пропущеного `lactose` для «сир», захист від хибного спрацьовування на «сироп», перевірка виключень у назві та кроках, 7 регресійних тестів у `ConstraintValidator.test.ts` та `MealPlanner.test.ts`.
- Output rejected or corrected: Залишено чинний словник `hasDirectConflict` без самовільного розширення; перевірено незмінність вхідних даних.
- Verification: tests/docs/manual check: `npm run verify` (lint, typecheck, 445 frontend-тестів, 230 backend-тестів) + 15 контрактних тестів.
- Related issue/PR/commit: commit `6d7df32` (`feature/constraint-validator-integration`).
- Lesson learned: Валідатор мусить перевіряти реальні назви інгредієнтів і кроків, а не довіряти лише прапорцю `containsAllergens` у шаблоні рецепта.
