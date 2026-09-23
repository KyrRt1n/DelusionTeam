# Cooksi — Todo & Done: Артем Волощенко

Персональний журнал завдань Артема в проєкті Cooksi. Зони відповідальності:
Full-stack «Профіль і локація», Database owner, branch flow, preferences і persistence.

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
- Залишилося:
  - пізніше реалізувати спрощену email/password автентифікацію;
  - реалізувати Prisma repository;
  - підключити `GET /api/preferences` і `PUT /api/preferences`;
  - додати API-тести;
  - провести командний review перед створенням міграції.
- Blocker: підключення preferences до HTTP/Prisma відкладено до мінімальної автентифікації.

## Todo

### Реалізувати спрощену email/password автентифікацію

- Status: відкладено, зараз не реалізовувати.
- Мінімальний scope: реєстрація, вхід, вихід і серверне визначення поточного користувача.
- Пароль зберігати лише як безпечний хеш; ніколи не зберігати й не логувати відкритий пароль.
- Не включати до першої версії підтвердження email, відновлення пароля, OAuth і складний
  захист від перебору.
- Перед реалізацією окремо погодити зміну Prisma-схеми та публічних auth routes.
- Acceptance: два користувачі можуть увійти незалежно й працювати лише зі своїм профілем.

### Створити першу Prisma migration

- Виконувати лише після review та явного схвалення схеми.
- Міграцію створювати командою Prisma, не редагувати файли міграції вручну.
- Acceptance: міграція застосовується до чистої PostgreSQL, а Prisma Client генерується.

### Реалізувати вибір магазину

- Зберігати лише `branchId`, назву, район і тип доставки.
- Не зберігати точну адресу користувача за замовчуванням.
- Реалізувати `GET /api/branches` після погодження джерела даних: mock або Silpo MCP.
- Acceptance: користувач обирає магазин і бачить той самий вибір після перезапуску.

### Додати тести своєї зони

- API-тести GET/PUT preferences;
- перевірка некоректного бюджету, кількості порцій і часу;
- перевірка збереження алергенів і техніки;
- перевірка відсутності точної адреси та секретів у БД/логах;
- тести вибору та повторного вибору магазину.

## Done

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
- Limitation: Prisma repository і HTTP routes ще не підключено.

## Decisions

### Стать користувача зберігається як enum

- Status: схвалено Артемом, реалізовано в Prisma draft.
- Values: `male`, `female`, `unspecified`.
- Reason: boolean може виразити лише два стани й не підтримує «не вказано».

### Ідентифікація користувача

- Status: схвалено Артемом 2026-09-24.
- Decision: не використовувати постійного demo-користувача; пізніше реалізувати просту
  email/password автентифікацію.
- Deferred scope: підтвердження email, відновлення пароля, OAuth і розширені механізми
  захисту не входять до першої реалізації.
- Consequence: Prisma repository і GET/PUT preferences routes залишаються непідключеними до
  окремого auth-завдання.

### Prisma migration

- Status: очікує командного review схеми.
- Rule: не створювати й не редагувати міграцію до схвалення draft.

## Known Blockers

- Повний `npm run verify` не проходить, тому що frontend і adapter contract test suites поки
  порожні. Backend profile tests проходять. Перевірку не можна вимикати або підміняти
  фіктивними тестами.
- Реалізацію preferences HTTP routes відкладено до мінімальної email/password автентифікації.

## AI Assistance

- AI використано для аналізу архітектури, підготовки Prisma draft, налаштування ESLint,
  декомпозиції profile flow, генерації типів, Zod-схеми й unit-тестів.
- Результат перевірено через Prisma CLI, ESLint, TypeScript і Vitest.
- Рішення щодо scope, міграцій, публічного API та user identity приймає людина/команда.
