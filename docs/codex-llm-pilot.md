# Локальний пілот Codex CLI й бібліотеки рецептів

Пілот призначений для локального або закритого демо під керуванням оператора. У віддаленому застосунку, доступному іншим користувачам, використовуйте готові шаблони до підтвердження OpenAI щодо такого використання підписки. [Режим Codex exec](https://learn.chatgpt.com/docs/non-interactive-mode) · [Використання Codex із підпискою ChatGPT](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan) · [Умови використання OpenAI](https://openai.com/policies/terms-of-use/)

## Підготовка

1. Встановіть Codex CLI окремо від Cooksi. Вкажіть абсолютний шлях до нативного `codex.exe` або `codex`, виділіть окрему директорію для авторизації й виберіть доступну вашому акаунту модель. Прапорці пілота перевірено на Codex CLI `0.172.0`. [Моделі Codex](https://learn.chatgpt.com/docs/models)

   ```powershell
   $env:COOKSI_PILOT_CODEX_BIN = 'C:/absolute/path/to/codex.exe'
   $env:COOKSI_PILOT_CODEX_HOME = Join-Path $env:LOCALAPPDATA 'Cooksi/codex-pilot'
   $env:COOKSI_PILOT_CODEX_MODEL = 'gpt-6.1-terra'
   $env:COOKSI_PILOT_CODEX_EFFORT = 'high'
   New-Item -ItemType Directory -Force $env:COOKSI_PILOT_CODEX_HOME | Out-Null
   $env:CODEX_HOME = $env:COOKSI_PILOT_CODEX_HOME
   & $env:COOKSI_PILOT_CODEX_BIN -c 'cli_auth_credentials_store="file"' -c 'forced_login_method="chatgpt"' login
   ```

   Виконайте вхід у ChatGPT у браузері. Для цього пілота використовуйте локальну машину й акаунт без керованих налаштувань Codex. Політики адміністратора можуть мати пріоритет над прапорцями CLI. Зберігайте файли авторизації в окремій локальній директорії з обмеженим доступом. На macOS/Linux задайте ті самі змінні через `export` і викличте нативний бінарник за його абсолютним шляхом.

2. Створіть порожню локальну PostgreSQL БД `cooksi_codex_pilot` і встановіть `COOKSI_PILOT_DATABASE_URL` із локальними обліковими даними. Команди запису пілота перевіряють loopback-хост, назву БД і дозволяють лише схему `public`. Для міграції передайте перевірену пілотну адресу стандартному скрипту Prisma в окремій сесії PowerShell.

   ```powershell
   $pilotDb = [uri]$env:COOKSI_PILOT_DATABASE_URL
   if ($pilotDb.Scheme -notin @('postgresql', 'postgres') -or
       $pilotDb.Host -notin @('localhost', '127.0.0.1', '[::1]') -or
       $pilotDb.AbsolutePath -cne '/cooksi_codex_pilot' -or $pilotDb.Fragment -or
       $pilotDb.Query -cnotin @('', '?schema=public')) { throw 'Очікується локальна cooksi_codex_pilot' }
   $savedDatabaseUrl = $env:DATABASE_URL
   try {
       $env:DATABASE_URL = $env:COOKSI_PILOT_DATABASE_URL
       npm run db:migrate --workspace=backend
   } finally {
       $env:DATABASE_URL = $savedDatabaseUrl
   }
   npm run db:generate --workspace=backend
   npm run recipe:import --workspace=backend
   npm run recipe:import --workspace=backend
   ```

   На порожній `Recipe` імпорт додає сім шаблонів. Другий імпорт додає нуль. Запустіть `npm run verify` із пілотною адресою, щоб перевірити повний вміст ручних записів, дедуплікацію та відкат транзакції в PostgreSQL.

## Сценарій демо

1. Запустіть `npm run llm:smoke --workspace=backend`. Пілот передає через stdin тільки синтетичний профіль, словник тестового каталогу й назви готових шаблонів. Дві страви в `source: "codex"` пройшли `ConstraintValidator`, підбір товарів і перевірку бюджету. Перегляньте `summary`, `nutrition`, `shoppingList` і `matchedIngredients[].allergenRisk`. Цілі калорій та БЖВ є орієнтирами промпта. Поживність обчислюється із доступних даних каталогу, а невідомі значення позначаються у плані. За алергій перевіряйте фактичний склад і етикетки.
2. Запустіть `npm run llm:smoke --workspace=backend -- --save`. У цьому запуску перегляньте нову пару страв. Оберіть `1`, `2` або `1 2` за порядком у `plan.dishes`, потім введіть `ТАК`. Enter на виборі або відмова на підтвердженні скасовує запис.
3. Після завершення процесу відкрийте PostgreSQL через Prisma Studio (`npm run db:studio --workspace=backend` з `DATABASE_URL` пілотної БД). У `Recipe` звірте назву, кроки й кількості на одну порцію, `source = codex`, `cliVersion`, `modelId`, `promptVersion` і `confirmedAt`. Після вибору однієї страви знайдіть тільки її серед записів цього запуску.
4. Для перевірки резервного сценарію тимчасово задайте `COOKSI_PILOT_CODEX_BIN` абсолютним шляхом до відсутнього файлу. Повторіть smoke. `source: "template"` і `fallbackReason` ідентифікують план із готових шаблонів. Запис у цьому сценарії недоступний.

## Формат і межі зберігання

`Recipe.template` містить `RecipeTemplate` із `id`, назвою, слотом прийому їжі, технікою, часом, інгредієнтами на одну порцію, кроками й ознаками алергенів. Джерело `manual` використовує стабільні ID шаблонів і Git-походження `addedBy = mykhailopulov`, `sourceCommit = eb08180d91f616697729aec9dc80abb8b20c24bf`. Поле `author` потребує окремого підтвердження авторства. Для поточних шаблонів воно порожнє.

Для `codex` бекенд зчитує версію нативного бінарника, записує ID моделі з `-m`, версію промпта й час підтвердження. Вибрана група зберігається однією транзакцією. Повторне підтвердження того самого нормалізованого рецепта з тією самою версією CLI, моделлю та версією промпта зберігає початковий запис. Ціни, товари, профілі й сирі відповіді CLI залишаються поза бібліотекою.

Codex працює в порожній тимчасовій директорії з `read-only`, `--ephemeral`, вимкненими інструментами й 30-секундним лімітом на запуск. Cooksi перевіряє фінальну відповідь за схемою CLI та Zod і видаляє тимчасові артефакти. `POST /api/meal-plans` бере рецепти з шаблонів у коді. Перед читанням бібліотеки для користувацьких планів потрібна повна доменна валідація. [Відкриті рішення щодо валідації](planning-validation-decisions.md)
