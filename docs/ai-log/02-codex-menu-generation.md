# AI interaction: Генерація меню через Codex у POST /api/meal-plans

- Date: 2026-11-26
- Author: DelusionTeam (AI / Backend)
- SDLC stage: Architecture & Coding
- Tool/model: Codex CLI (`gpt-6.1-terra`)
- Task and context supplied: Під’єднати підбір готових рецептів з PostgreSQL і генерацію відсутніх страв через Codex CLI у звичайному `POST /api/meal-plans`, із лімітами часу (30 с на виклик, 60 с на генерацію) та фіксацією походження `AiRun`.
- Prompt summary or link to transcript: Покроковий план із 4 підзадач у `PERSONAL_PROGRESS.md` (2026-11-26): підбір, генерація з повтором лише для дублікатів, UI історії/джерел, перевірка в Edge.
- Output used: Логіка добору в `createMealMenu.ts`, запис `AiRun` і джерел страв (`template`/`codex`), оновлення UI та `docs/codex-menu-generation.md`, автотести на дублікати, таймаути та недоступний CLI.
- Output rejected or corrected: Відхилено ідею зберігати тимчасову авторизацію Codex у репозиторії; ізольовано `COOKSI_CODEX_HOME` поза проєктом і додано `PreToolUse` хук захисту `.env`.
- Verification: tests/docs/manual check: `npm run verify` (446 frontend, 258 backend, 15 контрактних у окремому прогоні) + перевірка 3 сценаріїв у headless Edge проти локальної PostgreSQL.
- Related issue/PR/commit: commit `569ad6f`, `2684185`.
- Lesson learned: Ізоляція промпту (JSON-дані без інструментів) та детермінована перевірка після генерації дозволяють безпечно поєднувати готові й згенеровані страви.
