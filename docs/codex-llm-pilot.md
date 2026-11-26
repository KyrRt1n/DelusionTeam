# Локальний пілот Codex CLI й бібліотеки рецептів

Пілот призначений для локального або закритого демо під керуванням оператора. У віддаленому застосунку, доступному іншим користувачам, використовуйте готові шаблони до підтвердження OpenAI щодо такого використання підписки. [Режим Codex exec](https://learn.chatgpt.com/docs/non-interactive-mode) · [Використання Codex із підпискою ChatGPT](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) · [Умови використання OpenAI](https://openai.com/policies/terms-of-use/)

## Налаштування і перегляд бібліотеки

Перенесіть блок `COOKSI_PILOT_*` із [backend/.env.example](../backend/.env.example) у наявний `backend/.env`. Для `COOKSI_PILOT_DATABASE_URL` використайте облікові дані свого локального PostgreSQL і назву БД `cooksi_codex_pilot`. Звичайний застосунок використовує `DATABASE_URL`. Команди пілота автоматично читають `backend/.env` і перевіряють локальний хост, назву пілотної БД та схему `public`.

На машині, де вже проходило демо, `cooksi_codex_pilot` створена й мігрована. Щоб відкрити збережений рецепт, достатньо задати адресу пілотної БД і виконати з кореня репозиторію команду нижче. Відкрийте `http://127.0.0.1:5555`, виберіть `Recipe` і знайдіть `source = codex`. Вміст рецепта лежить у полі `template`. Для цього перегляду авторизація Codex не потрібна.

```powershell
npm run recipe:studio --workspace=backend
```

На новій машині запустіть локальний PostgreSQL і виконайте підготовку один раз. Якщо роль PostgreSQL не має права створювати БД, попередньо створіть `cooksi_codex_pilot` під відповідною роллю.

```powershell
npm run recipe:migrate --workspace=backend
npm run db:generate --workspace=backend
npm run recipe:import --workspace=backend
```

На порожній `Recipe` імпорт додає сім шаблонів. Повторний імпорт додає нуль. Для запуску тестів реальної БД передайте `COOKSI_PILOT_DATABASE_URL` у середовище процесу `npm run verify`.

## Авторизація Codex для генерації

Задайте `COOKSI_PILOT_CODEX_BIN` як абсолютний шлях до нативного `codex.exe` або `codex`. Для npm-інсталяції на Windows його можна знайти командою `Get-ChildItem (Join-Path $env:APPDATA 'npm/node_modules/@openai/codex') -Filter codex.exe -Recurse | Select-Object -ExpandProperty FullName`. Вкажіть у `COOKSI_PILOT_CODEX_HOME` окрему директорію поза репозиторієм. У прикладі нижче вона відповідає `%LOCALAPPDATA%/Cooksi/codex-pilot`. У `.env` запишіть повний шлях до цієї папки.

Якщо ви вже ввійшли в Codex через ChatGPT і CLI зберігає авторизацію в `~/.codex/auth.json`, можна використати її в окремій директорії пілота. У PowerShell скопіюйте тільки файл авторизації, якщо в директорії пілота ще немає власного. Тримайте цю директорію поза репозиторієм.

```powershell
$pilotHome = Join-Path $env:LOCALAPPDATA 'Cooksi/codex-pilot'
New-Item -ItemType Directory -Force -Path $pilotHome | Out-Null
$pilotAuth = Join-Path $pilotHome 'auth.json'
if (!(Test-Path -LiteralPath $pilotAuth)) {
    Copy-Item -LiteralPath (Join-Path $env:USERPROFILE '.codex/auth.json') -Destination $pilotAuth
}
```

Якщо авторизація зберігається в системному сховищі, увійдіть у тому самому акаунті для окремого профілю. В окремому терміналі задайте `CODEX_HOME` рівним `COOKSI_PILOT_CODEX_HOME`, тоді виконайте `codex -c 'cli_auth_credentials_store="file"' -c 'forced_login_method="chatgpt"' login`. Пілот розрахований на машину й акаунт без керованих налаштувань Codex. Прапорці перевірено на версії `0.172.0` з `gpt-6.1-terra` на `high`. [Моделі Codex](https://learn.chatgpt.com/docs/models)

## Сценарій демо

1. Запустіть `npm run llm:smoke --workspace=backend`. Пілот передає через stdin тільки синтетичний профіль, словник тестового каталогу й назви готових шаблонів. Дві страви в `source: "codex"` пройшли `ConstraintValidator`, підбір товарів і перевірку бюджету. Перегляньте `summary`, `nutrition`, `shoppingList` і `matchedIngredients[].allergenRisk`. Цілі калорій та БЖВ є орієнтирами промпта. Поживність обчислюється із доступних даних каталогу, а невідомі значення позначаються у плані. За алергій перевіряйте фактичний склад і етикетки.
2. Запустіть `npm run llm:smoke --workspace=backend -- --save`. У цьому запуску перегляньте нову пару страв. Оберіть `1`, `2` або `1 2` за порядком у `plan.dishes`, потім введіть `ТАК`. Enter на виборі або відмова на підтвердженні скасовує запис.
3. Після завершення процесу відкрийте Prisma Studio через `npm run recipe:studio --workspace=backend`. У `Recipe` звірте назву, кроки й кількості на одну порцію, `source = codex`, `cliVersion`, `modelId`, `promptVersion` і `confirmedAt`. Після вибору однієї страви знайдіть тільки її серед записів цього запуску.
4. Для перевірки резервного сценарію тимчасово задайте `COOKSI_PILOT_CODEX_BIN` абсолютним шляхом до відсутнього файлу. Повторіть smoke. `source: "template"` і `fallbackReason` ідентифікують план із готових шаблонів. Запис у цьому сценарії недоступний.

## Формат і межі зберігання

`Recipe.template` містить `RecipeTemplate` із `id`, назвою, слотом прийому їжі, технікою, часом, інгредієнтами на одну порцію, кроками й ознаками алергенів. Джерело `manual` використовує стабільні ID шаблонів і Git-походження `addedBy = mykhailopulov`, `sourceCommit = eb08180d91f616697729aec9dc80abb8b20c24bf`. Поле `author` потребує окремого підтвердження авторства. Для поточних шаблонів воно порожнє.

Для `codex` бекенд зчитує версію нативного бінарника, записує ID моделі з `-m`, версію промпта й час підтвердження. Вибрана група зберігається однією транзакцією. Повторне підтвердження того самого нормалізованого рецепта з тією самою версією CLI, моделлю та версією промпта зберігає початковий запис. Ціни, товари, профілі й сирі відповіді CLI залишаються поза бібліотекою.

Codex працює в порожній тимчасовій директорії з `read-only`, `--ephemeral`, вимкненими інструментами й 30-секундним лімітом на запуск. Cooksi перевіряє фінальну відповідь за схемою CLI та Zod і видаляє тимчасові артефакти. `POST /api/meal-plans` бере рецепти з шаблонів у коді. Перед читанням бібліотеки для користувацьких планів потрібна повна доменна валідація. [Відкриті рішення щодо валідації](planning-validation-decisions.md)
