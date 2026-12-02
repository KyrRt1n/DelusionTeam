# Технічні контракти: схема даних, API та формат помилок

Практична 4, крок 3. Документ збирає в одному місці контракти MVP і показує, як вони
пов'язані з історіями MVP Практичної 3 ([requirements-digest.md](requirements-digest.md), розділ 1;
[специфікація історій](requirements-and-scenarios/requirements.md)). Повні
Zod-схеми — у [API_CONTRACTS.md](API_CONTRACTS.md), схема БД — у
[schema.prisma](../backend/prisma/schema.prisma); цей файл їх не дублює, а підсумовує й
позначає, що реалізовано. Промпт: [prompts/4.3_technical_contracts.md](../prompts/4.3_technical_contracts.md).

Умовні позначки стану: **✅** реалізовано й перевірено тестами; **🟡** контракт є, код — заглушка;
**📝** пропозиція, потребує рішення команди; **⏭** Post-MVP (за рішеннями Практичної 3 контракт збережено, у MVP не реалізується).

## 1. Схема збереження даних

```mermaid
erDiagram
    User ||--o| UserPreferences : "має профіль"
    User ||--o{ StoreSelection : "обирає магазини"
    User ||--o{ MealPlan : "запускає плани"
    MealPlan ||--o{ Meal : "містить"
    MealPlan ||--o{ AiRun : "журнал LLM"
    Meal ||--o{ Ingredient : "потребує"
    Ingredient ||--o| ProductMatch : "зіставлено з товаром"
```

Усі PK — `uuid` (`@default(uuid())`), крім `UserPreferences.userId` (PK = FK на `User`).
Усі зв'язки дочірніх таблиць мають `onDelete: Cascade`: видалення користувача прибирає його
профіль, плани та все, що до них належить. Гроші — `Decimal(10,2)`, кількості — `Decimal(12,3)`.

### 1.1. Перелічення

| Enum | Значення |
| --- | --- |
| `Sex` | `male`, `female`, `unspecified` (у БД відображаються малими літерами) |
| `MealPlanStatus` | `DRAFT_GENERATING`, `DRAFT_READY`, `VALIDATING`, `MATCHING_PRODUCTS`, `READY`, `OVER_BUDGET`, `CART_CONFIRMED`, `FAILED` (в API — малими, `snake_case`) |
| `NutritionSource` | `PRODUCT`, `REFERENCE_ESTIMATE`, `UNKNOWN` |
| `Unit` | `G`, `KG`, `ML`, `L`, `PCS` |

### 1.2. Таблиці

| Сутність | Поле | Тип | Обмеження |
| --- | --- | --- | --- |
| `User` | `id` | uuid | PK |
| | `githubId` | text? | унікальне |
| | `displayName` | text | обов'язкове |
| | `avatarId` | text? | значення з фіксованого набору (перевіряє API) |
| | `createdAt` | timestamp | за замовчуванням `now()` |
| `UserPreferences` | `userId` | uuid | PK, FK → `User` |
| | `sex` | `Sex` | |
| | `ageYears` | int | діапазон 14–100 перевіряє API |
| | `heightCm`, `weightKg`, `targetWeightKg?` | decimal | діапазони перевіряє API |
| | `activityLevel`, `goal` | text | значення перевіряє API (G-8 у digest) |
| | `manualOverride` | json? | `{kcal, proteinG, fatG, carbsG}` |
| | `isDemoProfile` | bool | за замовчуванням `true` |
| | `appliances`, `allergens`, `exclusions` | text[] | |
| | `budgetPerDay` | decimal(10,2) | > 0 перевіряє API |
| | `budgetLevel?`, `goalFreeText?` | text | |
| | `servings`, `maxCookingMinutes` | int | |
| | `updatedAt` | timestamp | автоматично |
| `StoreSelection` | `id` | uuid | PK |
| | `userId` | uuid | FK → `User`; індекс |
| | `provider`, `branchId`, `label`, `cityOrDistrict` | text | унікальна трійка `(userId, provider, branchId)` |
| `MealPlan` | `id` | uuid | PK |
| | `userId` | uuid | FK → `User`; індекс `(userId, createdAt)` |
| | `status` | `MealPlanStatus` | |
| | `budget`, `totalPrice?` | decimal(10,2) | |
| | `servings`, `goal` | int, text | |
| `Meal` | `id`, `mealPlanId` | uuid | PK; FK → `MealPlan`; індекс |
| | `title`, `minutes` | text, int | |
| | `instructions` | json | кроки рецепта |
| | `kcalEstimate?`, `proteinEstimate?` | decimal | оцінка LLM, не джерело істини |
| `Ingredient` | `id`, `mealId` | uuid | PK; FK → `Meal`; індекс |
| | `canonicalName` | text | |
| | `amount` | decimal(12,3) | |
| | `unit` | `Unit` | |
| | `optional` | bool | за замовчуванням `false` |
| `ProductMatch` | `id` | uuid | PK |
| | `ingredientId` | uuid | FK → `Ingredient`, **унікальне** (один товар на інгредієнт) |
| | `providerProductId`, `name` | text | індекс по `providerProductId` |
| | `packageSize`, `packageUnit`, `quantity` | decimal, `Unit`, int | `quantity` — кількість упаковок |
| | `price` | decimal(10,2) | ціна однієї упаковки |
| | `nutritionJson?`, `nutritionSource` | json, `NutritionSource` | |
| | `checkedAt` | timestamp | |
| `AiRun` | `id`, `mealPlanId` | uuid | PK; FK → `MealPlan`; індекс |
| | `model`, `promptVersion`, `outcome` | text | |
| | `latencyMs` | int | |
| | `validationErrors?` | json | |

### 1.3. Відомі відхилення схеми від контракту

Описані в [requirements-digest.md](requirements-digest.md), розділ 6.2 (G-1…G-4, G-8):
розбіжність `milk`/`lactose`, відсутність у схемі `branchId`/`cartId`/знімка кошика плану,
`mealSlot`/`requiredAppliances`/`allergenRisk`, збереження `DailyNutritionTarget`. Зміни
схеми вимагають дозволу людини й нової міграції через `prisma migrate dev`.

## 2. Контракти API

Базовий шлях — `/api`; тіло — JSON (`Content-Type: application/json`); вхід користувача
визначається лише за cookie `cooksi_session`, ніколи за полем у запиті.

| Метод і шлях | Історії (US) | Запит | Успіх | Типові помилки | Стан |
| --- | --- | --- | --- | --- | --- |
| `GET /api/health` | перевірка системи | — | `200 {status:"ok", provider:"mock"\|"silpo", db:boolean}` | — (завжди 200; недоступна БД → `db:false`) | ✅ |
| `GET /api/auth/github` | US-1.2 | — | `302` на GitHub | `503 PROVIDER_UNAVAILABLE` | ✅ |
| `GET /api/auth/github/callback` | US-1.2 | query `code`, `state` | `302` на frontend + cookie сесії | `400 VALIDATION_FAILED`, `502`/`503 PROVIDER_UNAVAILABLE` | ✅ |
| `GET /api/auth/options` | US-1.2 | — | `200 {github: boolean, demo: boolean}` — які способи входу показувати | — | ✅ |
| `POST /api/auth/demo` | локальний запуск (Code Freeze) | `{account: "student"\|"athlete"}` (суворо); лише `DEMO_LOGIN=true` і не `NODE_ENV=production` | `200 {id, displayName, avatarId}` + cookie сесії | `400 VALIDATION_FAILED`, `503 PROVIDER_UNAVAILABLE` (вимкнено або немає seed-акаунтів) | ✅ |
| `GET /api/auth/me` | US-1.2, US-1.3 | cookie | `200 {id, displayName, avatarId}` | `401 AUTH_EXPIRED` | ✅ |
| `POST /api/auth/logout` | US-1.2 | cookie | `204` без тіла | — | ✅ |
| `PUT /api/account/avatar` | поза історіями | `{avatarId}` (суворо) | `200 {avatarId}` | `400 VALIDATION_FAILED`, `401 AUTH_EXPIRED` | ✅ |
| `GET /api/preferences` | US-1.3, US-4.1 | — | `200 UserProfile` | `401 AUTH_EXPIRED`, `404 PROFILE_NOT_FOUND` | ✅ |
| `PUT /api/preferences` | US-1.5, US-3.1a…US-3.5 | `UserProfile` без `userId`, `updatedAt` | `200 UserProfile` | `400 VALIDATION_FAILED`, `401 AUTH_EXPIRED` | ✅ |
| `POST /api/preferences/nutrition-target` | US-3.3b, US-3.5 (розрахунок у профілі) | чернетка профілю, як у `PUT /api/preferences` | `200` BMR, TDEE, цільові ккал і БЖВ (нічого не зберігається) | `400 VALIDATION_FAILED`, `401 AUTH_EXPIRED` | ✅ |
| `GET /api/branches?query=` | вибір магазину (US 2.1–2.4, спрощено) | `query` ≤ 100 символів (суворо) | `200 Branch[]` (без `query` — 3 магазини, найближчі до центру Києва; з `query` — ≤ 50 збігів; заголовки `x-catalog-provider`, `x-catalog-demo`) | `400 VALIDATION_FAILED`, `401 AUTH_EXPIRED`, `424 PROVIDER_UNAVAILABLE`, `429 RATE_LIMITED` | ✅ |
| `POST /api/meal-plans` | US-4.3, US-5.1, US-6.1, US-6.2, US-6.4 | `{branchId}` (суворо) | `201 MealPlanResult` (спрощений, див. API_CONTRACTS §5.1; підбір синхронний, тому без проміжного `202`); з `Accept: text/event-stream` — `200` SSE: події `progress` (`stage`, `checkedVariants`), потім одна `plan` або `error` (`{status, error}`) | `400 VALIDATION_FAILED`, `401 AUTH_EXPIRED`, `404 PROFILE_NOT_FOUND`, `404 PRODUCT_NOT_FOUND`, `415 VALIDATION_FAILED`, `422 NO_MATCHING_DISHES`, `424 PROVIDER_UNAVAILABLE`, `429 RATE_LIMITED`, `500 INTERNAL_ERROR` | ✅ |
| `GET /api/meal-plans/:id` | US-5.1…US-5.7, US-6.1, US-6.2, US-6.4 | — | `200 MealPlanResult` (спрощений) | `401 AUTH_EXPIRED`, `404 MEAL_PLAN_NOT_FOUND` (також для чужого плану й некоректного id) | ✅ |
| `POST /api/meal-plans/:id/recalculate` | US-6.3 (ручна заміна, G-14) | `{ingredientId: uuid, action:"replace"}` (суворо) | `200 MealPlanResult` | `400 VALIDATION_FAILED` (також інгредієнт не з плану), `401`, `404 MEAL_PLAN_NOT_FOUND`, `404 PRODUCT_NOT_FOUND` (немає придатної заміни, план не змінено), `424`, `429` | ✅ |
| `POST /api/meal-plans/:id/resize` | US-5.8 | `{direction:"smaller"\|"larger"}` (суворо; крок ±0.1 від початкових кількостей, межі 0.5…2.0) | `200 MealPlanResult` (перевищення бюджету — статус `over_budget`, не помилка) | `400 VALIDATION_FAILED` (`details.reason:"limit"` на межі), `401`, `404 MEAL_PLAN_NOT_FOUND` | ✅ |
| `GET /api/meal-plans/:id/products/:productId` | картка товару (фото, ціна, наявність у магазині плану) | `productId` = `providerProductId` (URL-encoded) | `200 ProductCard` (див. API_CONTRACTS §5.2) | `401 AUTH_EXPIRED`, `404 MEAL_PLAN_NOT_FOUND`, `404 PRODUCT_NOT_FOUND` (товару немає в плані), `424 PROVIDER_UNAVAILABLE`, `429 RATE_LIMITED` | ✅ |
| `GET /api/meal-plans/:id/dishes/:dishId/alternatives` | US-5.1 (інша страва) | `dishId` = uuid страви плану | `200 {alternatives: DishAlternative[]}` (≤ 3 готові рецепти під поточні умови, яких немає в плані й товари яких є в магазині плану; `estimatedCost` — цілі упаковки для страви) | `400 VALIDATION_FAILED` (`details.field:"dishId"`), `401`, `404 MEAL_PLAN_NOT_FOUND`, `404 PROFILE_NOT_FOUND`, `424`, `429` | ✅ |
| `POST /api/meal-plans/:id/dishes/:dishId/replace` | US-5.1 | `{recipeId}` (суворо) | `200 MealPlanResult` (страву замінено, список покупок і статус перераховано) | `400 VALIDATION_FAILED`, `401`, `404 MEAL_PLAN_NOT_FOUND`, `409` (паралельна зміна), `422 NO_MATCHING_DISHES` (рецепт уже не підходить, план не змінено), `424`, `429` | ✅ |
| `DELETE /api/meal-plans/:id` | видалення плану з «Мої плани» | — | `204` без тіла | `401 AUTH_EXPIRED`, `404 MEAL_PLAN_NOT_FOUND` (також чужий план і некоректний id) | ✅ |
| `POST /api/meal-plans/:id/cart/confirm` | Post-MVP (запис у кошик, Safe-Write) | `{confirmed:true}` (суворо, без значення за замовчуванням) | `200 CartResult` (тестовий каталог — демо-кошик у пам'яті; зміна ціни чи відсутність товару — у `warnings`, не `409`) | `400 VALIDATION_FAILED` (`details.field:"confirmed"`), `401`, `404 MEAL_PLAN_NOT_FOUND`, `424 PROVIDER_UNAVAILABLE` (`details.reason:"cart_write_unsupported"` для «Сільпо»: схему `silpo_add_cart_products` ще не записано), `429` | ⚠️ |
| `GET /api/meal-plans?limit=` | US-5.6, US-5.7 | `limit` 1…50 (необов'язковий) | `200 MealPlanListItem[]` (лише власні, новіші спершу) | `400 VALIDATION_FAILED`, `401 AUTH_EXPIRED` | ✅ (G-5 закрито) |
| `GET /api/silpo/connection` | ADR-0009 | — | `200 {configured, connected, expiresAt}` | `401 AUTH_EXPIRED` | ✅ |
| `POST /api/silpo/connect` | ADR-0009 | — | `200 {authorizeUrl}` + cookie PKCE/state (10 хв, `Path=/api/silpo`) | `401`, `424 PROVIDER_UNAVAILABLE`, `503 PROVIDER_UNAVAILABLE` (не налаштовано) | ✅ |
| `GET /api/silpo/callback` | ADR-0009 | query `code`, `state` | `302` на `settings?silpo=connected\|error` | — (будь-яка помилка → `?silpo=error`) | ✅ |
| `DELETE /api/silpo/connection` | ADR-0009 | — | `204` | `401 AUTH_EXPIRED` | ✅ |

Правила для всіх маршрутів, що змінюють або повертають дані користувача:

- без валідної сесії — `401` із `AUTH_EXPIRED`;
- план із чужим `userId` поводиться як неіснуючий (без розкриття факту існування);
- запит валідується Zod до виклику домену; невалідний — `400 VALIDATION_FAILED`;
- `POST …/cart/confirm` (Post-MVP) без `confirmed: true` ніколи не доходить до каталогу (B-02).

### 2.1. Приклад `GET /api/health`

```json
{ "status": "ok", "provider": "mock", "db": true }
```

## 3. Єдиний формат помилок

Будь-яка помилка API повертає тіло `ApiErrorSchema` ([API_CONTRACTS.md](API_CONTRACTS.md), розділ 5):

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Invalid preferences",
    "details": { "field": "budgetPerDay" }
  }
}
```

| Поле | Тип | Правило |
| --- | --- | --- |
| `error.code` | enum | один із фіксованого набору; клієнт розгалужується за кодом, а не за текстом |
| `error.message` | string | коротке повідомлення англійською для логів і розробників; не містить секретів, токенів, адрес, сирих відповідей MCP чи стеків |
| `error.details` | object? | необов'язкові структуровані подробиці (наприклад, перелік полів); без персональних даних |

Відповідність кодів HTTP-статусам:

| `code` | HTTP | Коли |
| --- | --- | --- |
| `VALIDATION_FAILED` | 400 | запит не пройшов схему, неправильний `state` OAuth, `confirmed` не `true` |
| `AUTH_EXPIRED` | 401 (403 — заборонений доступ) | немає сесії, сесія недійсна або термін минув |
| `PROFILE_NOT_FOUND` | 404 | профіль ще не збережено |
| `MEAL_PLAN_NOT_FOUND` | 404 | план не існує, належить іншому користувачу або `id` не є UUID |
| `NO_MATCHING_DISHES` | 422 | жодна страва не відповідає збереженим техніці, часу, алергенам і виключенням |
| `PRODUCT_NOT_FOUND` | 404 | товар або інгредієнт не знайдено |
| `OVER_BUDGET_UNRESOLVABLE` | 409 | перевищення бюджету не вдалося усунути заміною |
| `PROVIDER_UNAVAILABLE` | 424 (502/503 для входу) | каталог, MCP або GitHub недоступні |
| `RATE_LIMITED` | 429 | ліміт зовнішнього сервісу |
| `INTERNAL_ERROR` | 500 | непередбачена помилка |

Поточний стан: усі реалізовані маршрути (`auth`, `account`, `preferences`) повертають цей
формат; уніфікованого глобального обробника ще немає, тому невідомий маршрут і некоректний
JSON поки віддають стандартну відповідь Fastify (прогалина G-6). Коди для «план не знайдено»
й конфлікту ціни під час підтвердження кошика в наборі відсутні (G-12) — додавання коду
змінює публічний контракт і потребує дозволу людини.
