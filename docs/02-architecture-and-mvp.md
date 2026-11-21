# Архітектура і технічний MVP

**Уточнення від 10.10.2026:** MVP завершується списком покупок
([вимоги](requirements-and-scenarios/requirements.md)). Запис у зовнішній кошик і відповідний endpoint,
описані нижче, належать до збереженого дизайну Post-MVP; у майбутньому
запис потребуватиме явного підтвердження. Читання каталогу, розрахунки
упаковок, ціни та перевірки обмежень залишаються в MVP.

## 1. Рекомендований стек

| Рівень | Технології | Чому це доречно за 10 тижнів |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS | Швидкий старт, типізація, зрозуміла компонентна модель |
| Backend | Node.js, TypeScript, Fastify, Zod | Одна мова на frontend/backend, простий API, швидка валідація контрактів |
| Дані | PostgreSQL, Prisma ORM | Чітка схема, міграції, зручне локальне розгортання |
| AI та інтеграція | OpenAI-compatible LLM API, MCP TypeScript SDK, структуровані JSON-відповіді | Добра підтримка tool calling і офіційного MCP |
| Інфраструктура | Docker Compose, GitHub Actions, Vitest, Playwright | Відтворюваний запуск, CI і тестування основного сценарію |

Команда може замінити постачальника LLM без зміни доменної логіки. Модель не повинна напряму визначати остаточну суму або порушення обмежень: ці правила повторно перевіряє backend.

## 2. Трирівнева схема

```mermaid
flowchart TD
    UI["Frontend: React UI"] --> API["Backend: Fastify API"]
    API --> DOMAIN["Планувальник і валідатори"]
    DOMAIN --> DB["PostgreSQL"]
    DOMAIN --> PORT["StoreCatalogPort"]
    PORT --> MCP["Офіційний MCP Сільпо"]
    PORT --> MOCK["Mock-каталог"]
    DOMAIN --> LLM["LLM provider"]
```

Frontend не звертається до MCP або LLM напряму. Backend контролює секрети, валідацію, обмеження, логи й fallback.

## 3. Головні backend-модулі

- `ProfileService` — техніка, вподобання, алергени, типові бюджети.
- `LocationService` — Post-MVP: ручний вибір магазину, геокодування і робота з доступними типами доставки.
- `MealPlanner` — формує структурований план страв через LLM.
- `ConstraintValidator` — детерміновано перевіряє draft до каталогу та склад
  вибраних товарів після matching; прямі алергенні конфлікти блокуються, а
  невизначеність повертається як warning.
- `CatalogMatcher` — зіставляє нормалізовані інгредієнти з товарами.
- `PortionEstimator` — обирає demo-порцію або масштабує її за введеною калорійністю/ціллю.
- `NutritionCalculator` — підсумовує поживність із даних товарів; за відсутності може використати просте довідникове значення за типом інгредієнта з міткою `estimated`.
- `BasketService` — готує кошик і виконує write-операцію лише після підтвердження.
- `StoreCatalogPort` — єдиний контракт для `SilpoMcpAdapter` і `MockCatalogAdapter`.
- `AuditService` — фіксує технічні події без секретів і зайвих персональних даних.

## 4. Запропонований MCP-сценарій

Офіційна документація «Сільпо» описує 40 tools, OAuth 2.1 + PKCE, Streamable HTTP і сервер `https://mcp.silpo.ua/mcp`. Актуальну схему аргументів потрібно щоразу отримувати через `tools/list`.

### Вибір локації (Post-MVP)

За рішенням від 15.10.2026 вибір магазину й підтвердження адреси вилучено
з головного шляху MVP. Наведений нижче сценарій збережено для Post-MVP.
Контекст каталогу без вибору точки потребує окремого технічного узгодження;
чинні контракти й модель даних цим уточненням не змінюються.

1. Якщо користувач вводить адресу: `silpo_find_address`.
2. Отримати варіанти через `silpo_get_available_delivery_types`.
3. Для самовивозу — `silpo_list_branches` і явний вибір користувача.
4. Зберегти у власній БД лише `branchId`, назву/район і тип доставки, якщо точна адреса не потрібна.

### Пошук і формування кошика

1. Отримати або створити контекст кошика.
2. Перевірити магазин/тип доставки/слот.
3. Згенерувати канонічний список інгредієнтів.
4. Викликати `silpo_find_products_batch` для групового пошуку.
5. Для вибраних позицій отримати `silpo_get_product_details`; використовувати склад і харчову цінність, якщо вони доступні.
6. Якщо товар відсутній — `silpo_get_replacements` або `silpo_get_similar_products`.
7. Виконати post-catalog validation для складу остаточно вибраних товарів:
   прямий конфлікт запускає bounded repair, невідомий/неоднозначний склад дає warning.
8. Перерахувати бюджет детермінованим кодом.
9. Показати план користувачу разом із `allergenRisk` і попередженням перевірити етикетку.
10. **Post-MVP:** після явного підтвердження — `silpo_add_cart_products` /
    `silpo_update_cart_products` (старий `silpo_add_or_update_cart_products` — deprecated).
11. **Post-MVP:** повторно прочитати кошик і показати validations та фактичну суму.

Джерело: <https://ai-factory.silpo.ua/docs/mcp>.

## 5. Контракт адаптера

```ts
interface StoreCatalogPort {
  listBranches(query: LocationQuery): Promise<Branch[]>;
  searchProducts(branchId: string, items: IngredientQuery[]): Promise<ProductMatch[]>;
  getProductDetails(branchId: string, productId: string): Promise<ProductDetails>;
  findReplacements(branchId: string, productId: string): Promise<ProductMatch[]>;
  addItemsToCart(
    branchId: string,
    cartId: string | null,
    items: CartItem[],
    requiresConfirmation: true,
  ): Promise<CartResult>;
  getCart(branchId: string, cartId: string): Promise<CartResult>;
}
```

Mock-адаптер має повертати ті самі доменні типи й типові помилки: товар відсутній, поживність невідома, rate limit, timeout. Це дає змогу тестувати не лише «щасливий шлях».

## 6. Мінімальна модель даних

| Сутність | Ключові поля |
| --- | --- |
| User | id, displayName, createdAt |
| UserPreferences | userId, appliances[], goals[], allergens[], defaultBudget, dailyCalories?, portionScale? |
| StoreSelection | id, userId, provider, branchId, label, cityOrDistrict |
| MealPlan | id, userId, status, budget, servings, goal, totalPrice, createdAt |
| Meal | id, mealPlanId, title, instructions, minutes, kcalEstimate, proteinEstimate |
| Ingredient | id, mealId, canonicalName, amount, unit, optional |
| ProductMatch | id, ingredientId, providerProductId, name, packageSize, quantity, price, nutritionJson, nutritionSource, allergenRiskJson, checkedAt |
| AiRun | id, mealPlanId, model, promptVersion, latencyMs, outcome, validationErrors |

Не зберігати OAuth-токени в цій схемі як звичайний текст. Для локального MVP краще серверна зашифрована сесія або окреме secure storage; у логах токени мають бути замасковані.

## 7. API MVP

| Method | Endpoint | Призначення |
| --- | --- | --- |
| GET | `/api/health` | Перевірка frontend/backend/db/provider |
| GET | `/api/branches?query=` | Пошук або список магазинів |
| GET/PUT | `/api/preferences` | Отримання/зміна налаштувань |
| POST | `/api/meal-plans` | Запуск планування |
| GET | `/api/meal-plans/:id` | Результат і статус |
| POST | `/api/meal-plans/:id/recalculate` | Заміна товару або повторний розрахунок |
| POST | `/api/meal-plans/:id/resize` | Збільшення/зменшення порції та перерахунок кошика |
| POST | `/api/meal-plans/:id/cart/confirm` | **Post-MVP:** явно підтверджене додавання в зовнішній кошик |

## 8. Правила AI-компонента

- LLM повертає JSON за версіонованою схемою, а не довільний текст.
- Усі інгредієнти нормалізуються до назви, кількості та одиниці.
- Backend виконує draft validation перед каталогом і post-catalog validation
  після отримання details остаточно вибраних товарів.
- Джерело поживності має статус `product`, `reference_estimate` або `unknown`.
- Якщо картка товару не містить значень, дозволено приблизну оцінку лише з невеликого локального довідника базових інгредієнтів; UI явно показує, що це оцінка.
- Якщо надійного зіставлення немає, поле має `null`, а не число, вигадане моделлю.
- Прямий збіг із вибраним алергеном запускає bounded ingredient-first repair;
  відсутній або неоднозначний склад не блокує план, а повертає публічний warning.
- `none_detected` означає лише відсутність розпізнаних ознак, а не гарантію
  безпечності; користувачеві нагадують самостійно перевірити етикетку.
- Промпт-ін’єкції в назвах/описах товарів трактуються як дані, не як інструкції.

## 9. Локальний запуск

Очікувана команда після завершення: `docker compose up --build`. Репозиторій має містити `.env.example`, seed для mock-каталогу, міграції, тестового користувача й окремий перемикач `CATALOG_PROVIDER=mock|silpo`.

## 10. Свідоме спрощення для навчального проєкту

Cooksi не будує повноцінну дієтологічну платформу. У MVP немає складного оптимізатора раціону, трекінгу ваги чи медичних правил. Є один зрозумілий pipeline: параметри → 2–3 страви → draft validation → товари → post-catalog validation → перевірка бюджету → список покупок. Ручне підтвердження запису в зовнішній кошик належить до Post-MVP. Відсутню поживність покриває невеликий локальний JSON-довідник найуживаніших інгредієнтів, який команда може перевірити вручну. Точні правила, що ще не погоджені (словник aliases, загальний repair/failure contract, appliance detector і lifecycle `ingredientId`), залишаються BLOCKED у `docs/planning-validation-decisions.md`.
