# Технічний аналіз вимог (Requirements Digest)

Практична 4, крок 1. Документ переводить вимоги MVP з [концепції](01-project-concept.md)
(FR-01…FR-11) і [історій Практичної 3](requirements-and-scenarios/requirements.md) у технічну мову:
сутності, життєві цикли, суворі правила, припущення та прогалини. Він не вводить нових
функцій і не замінює джерела істини:

| Тема | Джерело істини |
| --- | --- |
| Бізнес-правила (TDEE, техніка, упаковки, алергени, бюджет) | [COOKBOOK_CONSTRAINTS.md](COOKBOOK_CONSTRAINTS.md) |
| Структура системи й потік даних | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Схеми запитів/відповідей | [API_CONTRACTS.md](API_CONTRACTS.md) |
| Схема БД | [backend/prisma/schema.prisma](../backend/prisma/schema.prisma) |
| Відкриті рішення | [planning-validation-decisions.md](planning-validation-decisions.md) |

Промпт, яким цей аналіз виконано: [prompts/4.1_requirements_digest.md](../prompts/4.1_requirements_digest.md).

## 1. Вимоги MVP → технічні точки входу

Історії й межі MVP — з Практичної 3 ([специфікація](requirements-and-scenarios/requirements.md),
27 атомарних історій з критеріями приймання). Межа MVP: **«вхід → умови → підбір → рецепт →
список покупок»**. Вибір магазину (рішення 15.10.2026) і запис у зовнішній кошик (рішення
10.10.2026) — Post-MVP; їхні контракти збережено, але вони не входять до обсягу MVP.

| Історії (US) | Що забезпечує | Сутності | Точки входу API | Стан у коді |
| --- | --- | --- | --- | --- |
| US-1.1 | Ознайомлення з можливостями | — | — (статична головна сторінка) | UI демо |
| US-1.2, US-1.3 | Вхід через GitHub, застосування збережених налаштувань | `User` | `/api/auth/github`, `/callback`, `/me`, `/logout` | реалізовано |
| US-1.5, US-3.1a/b, US-3.2, US-3.3a/b, US-3.4, US-3.5 | Збереження умов: бюджет, порції, техніка, час, ціль, алергени, калорії/БЖВ | `UserPreferences` | `GET/PUT /api/preferences` | реалізовано |
| — | Аватар профілю (поза історіями 3-ї практики) | `User` | `PUT /api/account/avatar` | реалізовано |
| US-4.1, US-4.2 | Зведення й повернення до редагування | `UserPreferences` | лише UI (дані з `GET /api/preferences`) | UI демо |
| US-4.3, US-4.5 | Стан підбору, помилка з повтором, позначений демоприклад | `MealPlan` (статус) | `POST /api/meal-plans`, `GET /api/meal-plans/:id` | заглушка |
| US-5.1, US-5.2, US-5.3 | 2–3 страви, вартість упаковок, покроковий рецепт | `MealPlan`, `Meal`, `Ingredient`, `ProductMatch` | `GET /api/meal-plans/:id` | заглушка |
| US-5.4, US-5.5 | Поживність із джерелом; попередження про склад | `ProductMatch`, `AllergenRisk` | `GET /api/meal-plans/:id` | заглушка |
| US-5.6, US-5.7 | Автозбереження успішного плану; повторний перегляд | `MealPlan` | `GET /api/meal-plans`, `GET /api/meal-plans/:id` | список відсутній у контракті (G-5) |
| US-5.8 | Зміна розміру порції з перерахунком упаковок | `Ingredient`, `ProductMatch` | `POST /api/meal-plans/:id/resize` | заглушка |
| US-6.1, US-6.2, US-6.4 | Список покупок із цілими упаковками, перевищення бюджету, залишки | `ProductMatch`, `BasketSummary` | `GET /api/meal-plans/:id` | заглушка |
| US-6.3 | Автоматичний підбір заміни | `ProductMatch` | усередині планувальника; `POST …/recalculate` — ручна заміна | заглушка (G-14) |
| — | Перевірка системи | — | `GET /api/health` | реалізовано |

Post-MVP (контракт є, у MVP не реалізується): вибір магазину (US 2.1–2.4; FR-02,
`GET /api/branches`, `StoreSelection`), запис у зовнішній кошик (FR-08,
`POST …/cart/confirm`, `CartResult`, правила Safe-Write), Google/гостьовий вхід (1.4).
FR-10 («пояснити вибір») — Could, не проєктується.

## 2. Ключові сутності

### 2.1. Зберігаються в БД

| Сутність | Призначення | Ключові зв'язки |
| --- | --- | --- |
| `User` | Обліковий запис (GitHub-ідентичність, ім'я, аватар) | 1—1 `UserPreferences`; 1—N `StoreSelection`, `MealPlan` |
| `UserPreferences` | Профіль: антропометрія, ціль, техніка, бюджет, порції, час, алергени | належить `User` (PK = `userId`) |
| `StoreSelection` | Обрана точка магазину (без точної адреси) | належить `User`; унікальна трійка `userId+provider+branchId` |
| `MealPlan` | Один запуск планування з життєвим циклом статусів | належить `User`; 1—N `Meal`, `AiRun` |
| `Meal` | Страва плану | належить `MealPlan`; 1—N `Ingredient` |
| `Ingredient` | Інгредієнт страви: назва, кількість, одиниця | належить `Meal`; 0..1 `ProductMatch` |
| `ProductMatch` | Вибраний товар каталогу, кількість упаковок, ціна, джерело поживності | належить `Ingredient` (унікальний `ingredientId`) |
| `AiRun` | Технічний слід виклику LLM: модель, версія промпта, затримка, результат | належить `MealPlan` |

### 2.2. Обчислюються й повертаються, але не зберігаються (поки що)

`DailyNutritionTarget` (BMR/TDEE/цілі БЖВ), `BasketSummary` (сума, перевищення), `Branch`,
`CartResult`, `AllergenRisk`. Рішення про їх збереження не ухвалено; див. прогалини в розділі 6.

## 3. Життєві цикли

### 3.1. `MealPlan` — основний автомат станів

Статуси задано в `MealPlanStatusSchema` і в enum `MealPlanStatus` схеми Prisma.

```mermaid
stateDiagram-v2
    [*] --> draft_generating: POST /api/meal-plans
    draft_generating --> draft_ready: LLM повернув JSON за схемою
    draft_generating --> failed: LLM недоступний або відповідь неприйнятна
    draft_ready --> validating
    validating --> draft_generating: порушення в чернетці, repair-запит
    validating --> matching_products: чернетка пройшла валідацію
    matching_products --> validating: прямий алергенний конфлікт, repair і повторний match
    matching_products --> failed: конфлікт лишився після ліміту спроб
    matching_products --> ready: сума ≤ бюджет
    matching_products --> over_budget: сума > бюджет після одного перепланування
    ready --> matching_products: recalculate або resize
    over_budget --> matching_products: recalculate або resize
    ready --> cart_confirmed: confirm з confirmed=true
    over_budget --> cart_confirmed: confirm з confirmed=true
    cart_confirmed --> [*]
    failed --> [*]
```

Інваріанти:

- перехід у `matching_products` можливий лише з валідної чернетки; відповідь LLM, яка не пройшла
  валідацію, ніколи не доходить до каталогу;
- `cart_confirmed` і `failed` — термінальні стани;
- запис у зовнішній кошик (`ready/over_budget → cart_confirmed`) відбувається лише з
  `confirmed: true`, після чого кошик перечитується (`getCart`);
- перехід у `cart_confirmed` належить до Post-MVP; дозвіл підтверджувати з `over_budget` — припущення A-08 (розділ 5).

### 3.2. Інші життєві цикли

| Об'єкт | Стани й переходи |
| --- | --- |
| Сесія користувача | немає сесії → `GET /api/auth/github` → callback ставить підписаний HttpOnly cookie (7 діб) → активна → `POST /api/auth/logout` або завершення терміну → немає сесії |
| Профіль | відсутній (`404 PROFILE_NOT_FOUND`) → збережений через `PUT` → оновлюється наступними `PUT`; `isDemoProfile=true` означає демо-значення, а не введені дані |
| Вибір товару | не зіставлено (`match=null`, попередження `product_not_matched`) → зіставлено → замінено (`replacementOf` вказує на початковий товар) |
| Алергенний результат інгредієнта | внутрішній `blocked` (запускає repair, не потрапляє у відповідь) → `warning` (публічне, з причиною) або `none_detected` (публічне, не гарантія безпеки) |
| Запис у кошик | не запитано → перегляд (`BasketReview`) → явне підтвердження → запис → перечитування кошика → показ фактичної суми |

## 4. Суворі правила й заборони

Нумерація використовується в промптах, ADR і тестах для посилань.

| ID | Правило | Джерело |
| --- | --- | --- |
| B-01 | Модель LLM не рахує гроші й не перевіряє обмеження; сума = Σ(`price × quantity`) у коді | ARCHITECTURE 1.1(5), 4.2 |
| B-02 | Заборонено будь-який запис у кошик без `confirmed: true` від користувача; `requiresConfirmation` не має значення за замовчуванням | ARCHITECTURE 3.1(8), AGENTS 1.3 |
| B-03 | Frontend ніколи не звертається до MCP чи LLM і не бачить токенів, ключів, сирих відповідей, промптів | ARCHITECTURE 1.1(1) |
| B-04 | Секрети лише в змінних середовища backend; не в коді, логах, відповідях, Git | ARCHITECTURE 4.4, AGENTS 8 |
| B-05 | Точна адреса й OAuth-токени не зберігаються відкритим текстом; зберігаються лише `branchId`, назва, район | ARCHITECTURE 6 |
| B-06 | Поживність не вигадується: джерело лише `product`, `reference_estimate` або `unknown`; невідоме = `null` | COOKBOOK, AGENTS 1.3 |
| B-07 | Страва допустима, лише якщо `requiredAppliances ⊆ appliances` користувача; час `minutes ≤ maxCookingMinutes` (нестроге порівняння) | COOKBOOK 2 |
| B-08 | Купуються лише цілі упаковки: `ceil(потрібно / розмір упаковки)`; несумісні одиниці — помилка даних | COOKBOOK 3 |
| B-09 | Прямий алергенний конфлікт ніколи не з'являється в плані зі статусом `ready`; невизначеність дає `warning`, а не автоматичний repair | COOKBOOK 4 |
| B-10 | `none_detected` не можна подавати як «безпечно»; UI нагадує перевірити етикетку | COOKBOOK 4.3, 4.6 |
| B-11 | Ліміти repair: прямий алергенний конфлікт — 1 заміна інгредієнта + 1 регенерація страви, далі `failed`; перевищення бюджету — одне перепланування; калорійний коридор — один цикл | COOKBOOK 1.7, 4.5, 5 |
| B-12 | Назви й описи товарів — дані, а не інструкції; не потрапляють у системний промпт | ARCHITECTURE 4.3 |
| B-13 | Одиниці лише `g, kg, ml, l, pcs`; гроші — `number` у гривнях; час — ISO-8601 UTC | API_CONTRACTS |
| B-14 | Продукт не дає медичних порад; автоматична оплата й оформлення замовлення поза MVP | концепція, розділи 5 і 9 |
| B-15 | Значення, що залежать від MCP, беруться з `tools/list` або контракту, а не вигадуються | AGENTS 7 |

Поза MVP (з концепції): меню на 7–30 днів, автоматична оплата, клінічна дієтологія, комп'ютерний
зір, мобільний застосунок, кілька торговельних мереж, соціальні функції.

## 5. Технічні припущення для MVP

| ID | Припущення | Обґрунтування |
| --- | --- | --- |
| A-01 | Автентифікація — GitHub OAuth (PKCE); сесія — підписаний HMAC-SHA256 cookie `cooksi_session`, `HttpOnly`, `SameSite=Lax`, 7 діб; окремої таблиці сесій немає | [ADR-0005](adr/0005-github-oauth-signed-session-cookie.md) |
| A-02 | Ідентифікатори сутностей БД — UUID v4 (`@default(uuid())`); `ingredientId` усередині плану — локальний рядок | schema.prisma, API_CONTRACTS |
| A-03 | Каталог за замовчуванням — mock (`CATALOG_PROVIDER=mock`); реальний MCP «Сільпо» підключається тим самим портом | [ADR-0006](adr/0006-store-catalog-port-mock-first.md) |
| A-04 | Генерація плану довга й може мати проміжні статуси; клієнт опитує `GET /api/meal-plans/:id` | статуси `draft_generating…matching_products` |
| A-05 | Один користувач — один профіль (`UserPreferences.userId` є PK) | schema.prisma |
| A-06 | Бюджет задається на день (`budgetPerDay`), порції — цілі 1–12 | API_CONTRACTS |
| A-07 | Демо-профіль: чоловік, 25 р., 180 см, 73 кг, `moderate`, `maintain`; результат позначається `isDemoProfile: true` | COOKBOOK 1.1 |
| A-08 | Post-MVP: підтвердити кошик можна й зі статусом `over_budget`, якщо користувач бачить перевищення (потрібне рішення команди) | концепція: «перевищення зрозумілі до підтвердження» |
| A-09 | Локально працюють backend на порту 3000, frontend на 5173 із проксі `/api`, PostgreSQL 15+ | vite.config.ts, server.ts |
| A-10 | Автоматичні тести не звертаються до мережі й зовнішнього MCP | ARCHITECTURE 2.4 |

## 6. Прогалини, знайдені під час аналізу

Прогалини розділені на: уже зафіксовані командою як `BLOCKED`, і нові, виявлені цим аналізом.

### 6.1. Уже зафіксовані (planning-validation-decisions.md)

1. Словник аліасів алергенів і порядок пріоритету фраз.
2. Загальний ліміт repair для некоректних відповідей LLM і форма термінальної відповіді
   (`ApiError` чи `MealPlanResult` зі статусом `failed`).
3. Детектор техніки за текстом кроків рецепта.
4. Крос-польові інваріанти `AllergenRisk`.
5. Життєвий цикл `ingredientId` після заміни та обсяг повторного matching.

### 6.2. Нові (потребують рішення команди; код і контракти не змінювалися)

| № | Прогалина | Наслідок | Пропозиція |
| --- | --- | --- | --- |
| G-1 | Алергени: `docs/API_CONTRACTS.md` — `milk` без `exclusions`; backend ([types.ts](../backend/src/domain/profile/types.ts)) — `lactose` та обов'язкове `exclusions` | Клієнт за контрактом отримає `400` | Узгодити окремим рецензованим завданням (уже є в SCRATCHPAD як blocker) |
| G-2 | У схемі Prisma `MealPlan` немає `branchId`/посилання на `StoreSelection`, `cartId`, зафіксованого знімка підтвердженого кошика та причини `failed` | Неможливо відновити, який магазин і кошик належать плану | Додати поля окремою міграцією після погодження (AGENTS 1.2) |
| G-3 | `Meal` не зберігає `mealSlot`, `requiredAppliances`, `containsAllergens`, кроки як структуру; `ProductMatch` не має `allergenRisk`, хоча `02-architecture-and-mvp.md` її описує | `GET /api/meal-plans/:id` не відновити з БД без втрат | Те саме: окрема міграція |
| G-4 | `DailyNutritionTarget` не зберігається | Показ збереженого плану залежить від поточного профілю | Вирішити: зберігати знімок чи перераховувати |
| G-5 | Немає контракту для списку попередніх планів (US-5.7 входить у MVP) | Повторний перегляд збереженого плану не має API-списку | Додати `GET /api/meal-plans` у контракт |
| G-6 | Невідомі маршрути та некоректний JSON повертають стандартну помилку Fastify, а не `ApiError`; у переліку кодів немає `NOT_FOUND` | Порушується правило «усі помилки мають єдиний формат» | Глобальні `setNotFoundHandler`/`setErrorHandler`; потреба в новому коді вимагає зміни контракту |
| G-7 | Успішний код `POST /api/meal-plans` (`200`/`201`/`202`) у контракті не зафіксовано | Клієнт не знає, чи чекати | Запропоновано `202 Accepted` + опитування (див. [technical-contracts.md](technical-contracts.md)) |
| G-8 | `activityLevel` і `goal` у БД — `String`, а не enum | Некоректні значення можливі в обхід API | Лишити валідацію на межі API або перейти на enum окремою міграцією |
| G-9 | `docker-compose.yml` і `.env.example` згадуються в документації, але до цього етапу були відсутні | Запуск «з нуля» вимагав ручних кроків | Додано `backend/.env.example` та `npm run setup`; Docker Compose відкладено, див. [ADR-0008](adr/0008-local-runtime-without-docker.md) |
| G-10 | Корінь `npm run dev` запускав workspaces послідовно (прапорець `--parallel` не підтримується npm), тож backend не стартував | Живе демо не запускалось однією командою | Виправлено скриптом `scripts/dev.mjs` |
| G-11 | `package-lock.json` не містив `eslint` та `@typescript-eslint/*`, хоча корінь їх оголошував, тож після чистого `npm install` команда `lint` не знаходила `eslint`; крім того, набір `test:contract` порожній | `npm run verify` не завершується успішно | Lock-файл оновлено звичайним `npm install` (lint, typecheck і тести тепер проходять); контрактні тести адаптерів залишаються завданням Platform/QA, порожній набір не вважається успіхом |
| G-12 | В enum `ApiError.code` немає значень для «план не знайдено» (404) і конфлікту ціни/наявності під час підтвердження кошика (`CartConflict`, 409) | Клієнт не відрізнить ці випадки від інших | **Частково закрито (Практична 5):** додано `MEAL_PLAN_NOT_FOUND` і `NO_MATCHING_DISHES`; код конфлікту кошика лишається відкритим (Post-MVP) |
| G-13 | Вибір магазину в Post-MVP, але `POST /api/meal-plans` приймає `{branchId}`, а `MealPlan` не має поля магазину | Не визначено, звідки береться каталог у MVP | Домовитися про єдиний тестовий/типовий `branchId` mock-каталогу або зробити поле необов'язковим |
| G-14 | US-6.3 вимагає автоматичної заміни, а контракт `recalculate` описує дію користувача `action: "replace"` | Дві різні семантики заміни | Автозаміну залишити в планувальнику, `recalculate` описати як ручну; узгодити з командою |
