# AI interaction: TDEE/БЖВ-цілі, чесний over_budget і eval-набір

- Date: 2026-11-30
- Author: DelusionTeam (Backend / AI)
- SDLC stage: Coding, Evaluation & Security
- Tool/model: Antigravity / Codex
- Task and context supplied: Реалізувати чисті функції `computeBmr`, `computeTdee`, `computeTargetKcal`, `computeMacroSplit`, `computeDailyNutritionTarget` за `docs/COOKBOOK_CONSTRAINTS.md` §1.2–1.6, передавати `PromptNutritionTargets` у Codex і повертати `over_budget` замість `422`.
- Prompt summary or link to transcript: Запит на розблокування `over_budget` та додавання TDEE/БЖВ-цілей із інтеграцією eval-набору (`backend/src/domain/planning/__evals__/`).
- Output used: Чисті функції та константи в `NutritionCalculator.ts`, регресійні тести (`computeBmr.test.ts`, `computeMacroSplit.test.ts`), інтеграція в `createMealMenu.ts` і `MealPlanService.ts`, адаптація `evalSuite.test.ts` і `promptInjection.test.ts`.
- Output rejected or corrected: Заборонено передавати `userId` чи `computedAt` у промпт Codex (`PromptNutritionTargets` містить лише числові цілі); виправлено тести під чесний `over_budget`.
- Verification: tests/docs/manual check: `npm run verify` (lint, typecheck, 446 frontend, 289 backend, 15 contract тестів).
- Related issue/PR/commit: branch `feature/over-budget-tdee-targets`.
- Lesson learned: Eval-кейси та prompt-injection тести мають перевіряти інваріанти безпеки й бюджету незалежно від формулювання відповіді моделі.
