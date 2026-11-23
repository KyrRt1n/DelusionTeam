# Cooksi — Todo & Done: Артем Волощенко

Персональний журнал завдань Артема в проєкті Cooksi. Зони відповідальності:
Full-stack «Профіль і локація», Database owner, preferences і persistence.
Вибір магазину відкладено за межі MVP та вилучено з поточного списку завдань Артема.

Цей файл не замінює командний `SCRATCHPAD.md`. Тут фіксується лише робота Артема:
що заплановано, що виконано, як перевірено та які рішення ще очікуються.

## In Progress

### Збереження налаштувань та API

- Власник: Артем.
- Мета: зберігати й отримувати налаштування користувача через backend.
- Уже виконано:
  - Prisma-модель `UserPreferences` узгоджено з `docs/API_CONTRACTS.md`;
  - стать зберігається як Prisma enum `Sex`, а не як довільний рядок або boolean;
  - створено доменні типи профілю;
  - додано Zod-валідацію вхідних даних;
  - реалізовано незалежний від HTTP і Prisma `ProfileService`;
  - додано два unit-тести `ProfileService`.
- Backend-реалізація: Prisma repository, `GET/PUT /api/preferences` і API-тести додані.
- Перевірено 2026-10-19: реальна PostgreSQL 18, збереження після нового підключення,
  незалежність двох тестових користувачів через API та підписані сесії.
- Залишилося: наскрізна браузерна перевірка двох реальних GitHub-акаунтів.

## Todo

### Silpo MCP — моя частина Етапу 2

- Підстава: рішення Етапу 1 (`docs/planning-validation-decisions.md`, розділ 11;
  [ADR-0009](adr/0009-silpo-account-linking.md)); план — `docs/silpo-mcp-integration-plan.md`.
- Модель `SilpoConnection` у `schema.prisma` і міграція через Prisma: унікальний `userId`,
  `accessTokenEnc`, `refreshTokenEnc` (nullable), `expiresAt`, дати, `onDelete: Cascade`.
- Репозиторій із шифруванням AES-256-GCM (`v1:iv:tag:ct`, ключ `SILPO_TOKEN_ENC_KEY`)
  і тести: шифрування/розшифрування, хибний ключ, токени не потрапляють у логи.
- Змінні в `.env.example`: `SILPO_MCP_URL`, `SILPO_OAUTH_CLIENT_ID`,
  `SILPO_OAUTH_REDIRECT_URI`, `SILPO_TOKEN_ENC_KEY`, `SILPO_DEFAULT_BRANCH_ID`.
- Разом з Олександром: `GET` і `DELETE /api/silpo/connection` у профілі; обмін токенами
  (`connect`/`callback`) — його зона.
- Acceptance: прив'язка зберігається лише зашифрованою, видаляється разом із користувачем
  і після відключення; `npm run verify` зелений.

### Перевірити вхід у Cooksi через GitHub OAuth

- Status: один реальний вхід через GitHub пройшов; `/api/auth/me` повернув 200
  і прочитав користувача з PostgreSQL. Ізоляцію API/БД двох тестових користувачів
  перевірено 2026-10-19; два реальні GitHub-входи у браузері ще не перевірено.
- Мінімальний scope: GitHub Authorization Code + PKCE, серверна сесія, вихід і поточний користувач.
- OAuth Silpo MCP належить інтеграційному потоку Олександра й не використовується для входу в Cooksi.
- Токен GitHub не зберігається в основній БД; cookie підписується серверним секретом.
- Acceptance: два користувачі можуть увійти незалежно й працювати лише зі своїм профілем.

### Додати тести своєї зони

- перевірка некоректного бюджету, кількості порцій і часу;
- перевірка збереження алергенів і техніки;
- перевірка відсутності точної адреси та секретів у БД/логах;

## Done

### Silpo MCP: рішення Етапу 1

- Date: 2026-11-21.
- Result: погоджено магазин за замовчуванням («Сільпо», вул. Сагайдачного, 41, самовивіз),
  незмінний для домену `StoreCatalogPort`, модель `SilpoConnection`, чотири ендпоінти,
  fallback на mock, змінні середовища й `@modelcontextprotocol/sdk`; ADR-0009 прийнято;
  правило Safe-Write оновлено під нові інструменти кошика. PR #18.
- Verification: живі виклики Silpo MCP лише на читання (магазини, слоти самовивозу,
  пошук товарів); `npm run verify` зелений.

### План підключення Silpo MCP

- Date: 2026-11-20.
- Result: `docs/silpo-mcp-integration-plan.md` — етапи та розподіл за ролями. PR #14 (злито).

### Таксономія алергенів: `lactose` замість `milk`

- Date: 2026-10-18.
- Result: публічне значення `lactose` (лише лактоза) у контракті, бізнес-правилах,
  записі рішень і сценаріях; збігається з backend і frontend. PR #17.

### Збереження preferences та ізоляція у PostgreSQL 18

- Date: 2026-10-19.
- До локальної `cooksi` застосовано дві наявні міграції без зміни схеми.
- Через справжні preferences routes, ProfileService і Prisma repository записано
  різні налаштування двох тимчасових користувачів; перевірено сирі значення БД
  та повторне читання після створення нового застосунку й Prisma Client.
- Перевірено дробові суми, техніку, порції, lactose та інші обмеження, ручні БЖВ
  і null; оновлення одного користувача не змінює налаштувань іншого.
- Підміна userId у тілі або query не змінює власника; без сесії або з хибним
  підписом повертається 401, некоректний бюджет — 400 без зміни збережених даних.
- Тестові користувачі та preferences видалені; відсутність залишків перевірено.
  Тимчасовий інтеграційний тест пройшов і видалений після перевірки.
- Межа: два реальні GitHub OAuth-входи та взаємодія у браузері не перевірялися.

### Перша Prisma-міграція для локальної PostgreSQL

- Date: 2026-09-25.
- Result: Артем явно схвалив створення міграції; Prisma згенерувала
  `20260925104907_initial_schema` і застосувала її до локальної бази `cooksi`.
- Verification: Prisma підтвердила відповідність бази схемі та згенерувала Client.
- Follow-up: міграцію злито в main разом із профілем.

### Backend профілю та GitHub входу

- Date: 2026-09-25.
- Result: додано Prisma repository, `GET/PUT /api/preferences`, API-тести,
  GitHub OAuth callback із PKCE, підписану серверну сесію та вихід.
- Verification: lint, typecheck, backend build, Prisma Client generation і десять
  backend тестів проходять.
- Limitation: один живий GitHub-вхід і читання користувача з БД підтверджені;
  preferences persistence та два користувачі ще не перевірені.

### Чернетка Prisma-схеми

- Date: 2026-09-23.
- Result: описано `User`, `UserPreferences`, `StoreSelection`, `MealPlan`, `Meal`,
  `Ingredient`, `ProductMatch` і `AiRun` без створення міграції.
- Verification: Prisma validation/generation, ESLint і TypeScript проходять.
- Branch: `feature/artem-profile-location`.
- Commits:
  - `bc7306a feat: add initial Prisma schema draft` — перша версія чернетки;
  - `acbeb86 feat: add profile domain foundation` — основа профілю та актуалізація схеми.

### Налаштування ESLint

- Date: 2026-09-23.
- Result: додано ESLint, TypeScript parser і TypeScript rules для frontend/backend.
- Verification: `npm run lint` проходить.
- Decision: не запускати автоматичний `npm audit fix --force` без окремого review.

### Основа профілю користувача

- Date: 2026-09-23.
- Result: додано доменні типи, Zod boundary і `ProfileService` через інтерфейс repository.
- Verification: два backend unit-тести проходять; workspace typecheck і lint проходять.
- Follow-up: Prisma repository, HTTP routes і міграцію додано 2026-09-25;
  потрібна жива перевірка API з PostgreSQL.

## Decisions

### Стать користувача зберігається як enum

- Status: схвалено Артемом, реалізовано в Prisma draft.
- Values: `male`, `female`, `unspecified`.
- Reason: boolean може виразити лише два стани й не підтримує «не вказано».

### Ідентифікація користувача

- Status: оновлено Артемом 2026-09-25.
- Decision: вхід у Cooksi через GitHub OAuth для першого прототипу; постійного
  demo-користувача немає. Silpo MCP OAuth залишається окремою інтеграцією.
- Consequence: `User.githubId` додано міграцією; preferences прив'язані до
  локального `User.id`, отриманого лише з підписаної сесії.

### Prisma migration

- Status: Артем схвалив локальне створення та застосування 2026-09-25;
  міграції `initial_schema` і `account_avatar` злиті в main.
- Rule: файли міграції генерує Prisma; не редагувати їх вручну.

### Silpo MCP: прив'язка акаунта та зберігання токенів

- Status: схвалено Артемом 2026-11-21 (Етап 1), див. ADR-0009.
- Decision: токени «Сільпо» — в окремій таблиці `SilpoConnection`, лише зашифровані на рівні
  застосунку; точна адреса не зберігається, магазин один для всіх і задається в env.

## Known Blockers

- Історично підтверджено один реальний GitHub-вхід; 2026-10-19 підтверджено
  preferences write/read та ізоляцію API/БД на PostgreSQL 18. Залишився браузерний
  сценарій із двома реальними GitHub-акаунтами на відновленій системі.

## AI Assistance

- AI використано для аналізу архітектури, підготовки Prisma draft, налаштування ESLint,
  декомпозиції profile flow, генерації типів, Zod-схеми й unit-тестів.
- Результат перевірено через Prisma CLI, ESLint, TypeScript і Vitest.
- AI використано для пошуку документації Silpo MCP, живих викликів MCP на читання
  та запису рішень Етапу 1.
- Рішення щодо scope, міграцій, публічного API та user identity приймає людина/команда.
