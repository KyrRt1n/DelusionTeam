# Spike: офіційний Silpo MCP

- Дата: 2026-11-21
- Виконавець: Олександр Ображей (Integration owner)
- Етап 0 з [плану підключення](silpo-mcp-integration-plan.md)
- Записані відповіді: [`backend/src/infra/catalog/__fixtures__/silpo/`](../backend/src/infra/catalog/__fixtures__/silpo/)

## 1. Як проводилось

1. `claude mcp add --transport http silpo https://mcp.silpo.ua/mcp` (локальна область Claude Code,
   у репозиторій не потрапляє).
2. Вхід через `/mcp` → Authenticate → `auth.silpo.ua` власним акаунтом.
3. Виклики лише інструментів читання через `claude -p --output-format stream-json`: відповіді
   збережено без змін (сирий `tool_result`). Кошик, профіль, замовлення й обране не
   читалися і не змінювалися.
4. Адреса для геокодера — публічний приклад зі схеми інструмента («Київ, вулиця Хрещатик, 1»),
   не адреса учасника. Особистих даних у fixtures немає.
5. Без токена та з недійсним токеном — прямі запити `curl` до `/mcp`.

## 2. Відповіді на відкриті питання

| Питання | Відповідь | Доказ |
| --- | --- | --- |
| Чи можна шукати без входу | **Ні.** Навіть `initialize` без токена → `401` з `WWW-Authenticate: Bearer … resource_metadata=…`; недійсний токен → `401 {"error":"invalid_token"}` | `curl`, розділ 1.5 |
| Формат цін | **Гривні, число з копійками** (`56.9`, `483.07`), не копійки | `find-products-batch.json` |
| Ціна вагового товару | `price` — за **1 кг**; `displayPrice` — за `displayRatio` (напр. `"100г"`): філе 483.07 грн/кг і 48.31 грн/100 г | `product-details-weighted.json` |
| Фасування | `displayRatio` — вміст однієї одиниці як рядок: `"840г"`, `"870г"`, `"10 шт"`. Окремих числових полів розміру й одиниці немає → треба парсити | `find-products-batch.json` |
| Вагові товари | `weighted: true`, `ratio: "кг"`, `step` **завжди в кг** (`0.35`, `0.5`) незалежно від `displayRatio` | опис `silpo_find_products_batch` |
| Наявність | `available` (boolean) і `stock` (число, для вагових — кг, напр. `5.25`). Товари з нульовим залишком можуть не потрапити в пошук | fixtures, опис інструмента |
| Поживність | У `attributes` українськими ключами: `"Енергетична цінність (кКал/кДЖ)": "53/222"` (рядок!), `"Білки (г)"`, `"Жири (г)"`, `"Вуглеводи (г)"`. Значення на 100 г. **Може бракувати полів** — у філе немає вуглеводів | `product-details-*.json` |
| Склад | `attributes["Склад"]` — є не в усіх товарів (у молока відсутній) | `product-details-*.json` |
| Ідентифікатори | `id` (UUID), `slug`, `externalProductId` (артикул, число), `companyId`, `branchId` | fixtures |
| Час життя токенів, scopes, ротація refresh | **Не з'ясовано**: Claude Code зберігає токени сам і не показує відповідь `/token`. Перевірити під час реалізації OAuth у бекенді | — |
| Redirect на `localhost` | **Дозволено**: DCR приймає `http://localhost/...` (spike 2026-09-27), вхід через Claude Code з локальним callback пройшов | розділ 1.2 |
| PKCE | Метадані тепер оголошують лише `S256` (у вересні було ще `plain`) | `/.well-known/oauth-authorization-server` |
| Розбіжність `deliveryType` | Підтверджено: пошук приймає 16 значень, `silpo_create_shopping_cart` — 8, `silpo_get_time_slots` — 9 | `tools-list.json` |
| `Cookie: mcp-user` | **Не з'ясовано**: ні схеми, ні відповіді його не згадують | — |
| Rate limits | Не опубліковані; 429 під час spike не отримано | — |

## 3. Що змінює реальний контракт

1. **Пошуку потрібен не лише `branchId`.** `silpo_find_products_batch`, `silpo_get_product_details`,
   `silpo_get_similar_products` вимагають `branchId`, `deliveryType`, `timeslotStart`, `timeslotEnd`.
   Ланцюжок без кошика: `silpo_find_address` → `silpo_get_available_delivery_types`
   (дає `branchId` для `DeliveryHome`) → `silpo_get_time_slots` (перший `available: true`).
   Сервер радить брати ці значення з кошика користувача (`silpo_get_shopping_cart_by_id`).
2. **Деталі товару — за `slug`, не за id.** Slug не можна будувати з назви; його треба зберігати
   з результатів пошуку.
3. **Заміни — два різні інструменти.** `silpo_get_replacements` (потрібен `companyId`, працює
   пакетом `productIds`) повертає кандидатів лише за ризику збирання; порожній `items: []` —
   нормальний результат. Для «немає в наявності» та альтернатив підходить
   `silpo_get_similar_products`.
4. **`silpo_add_or_update_cart_products` — DEPRECATED.** Замість нього `silpo_add_cart_products`
   і `silpo_update_cart_products`. Правило Safe-Write в `AGENTS.md`/`CLAUDE.md` посилається на
   стару назву — треба оновити (поза цим spike).
5. **Релевантність пошуку слабка.** «філе куряче» першими повертає копчене та в'ялене філе,
   «помідори» — солоні. `CatalogMatcher` має фільтрувати/ранжувати результати, а не брати перший.
6. **Акції.** `oldPrice` і `specialPrices` (напр. ціна за 2 шт) приходять окремо від `price`.
7. **Доставка має мінімальну суму й вартість** (`minOrderCost: 799`, `deliveryCost: 99`,
   пороги в `deliveryCostMap`) — це впливає на бюджет, якщо його рахувати повністю.

### Мапінг у `ProductMatch` / `ProductDetails`

| Поле порту | Джерело Silpo | Примітка |
| --- | --- | --- |
| `providerProductId` | `id` | плюс зберігати `slug` (потрібен для деталей) |
| `name` | `name` | |
| `packageSize`, `packageUnit` | парсинг `displayRatio`; для `weighted` — `step` у кг | формат рядка не задокументований |
| `price` | `price` | для вагових — за кг |
| `inStock` | `available` | |
| `checkedAt` | час відповіді | у відповіді немає |
| `nutritionPer100g` | `attributes` | `kcal` — перша частина рядка `"53/222"`; якщо хоч одного поля немає → джерело `unknown`, не вигадувати |
| `composition` | `attributes["Склад"]` | інакше `null` |

Порт (`StoreCatalogPort`) зараз приймає лише `branchId`; для Silpo потрібен контекст
доставки (`deliveryType` + часовий слот) і `companyId`. Це зміна порту — рішення в
[ADR-0009](adr/0009-silpo-account-linking.md) та на зустрічі команди (Етап 1).

## 4. Інструменти

42 інструменти (у документації «40»). Повний список і схеми 14 потрібних Cooksi — у
`__fixtures__/silpo/tools-list.json`. Схеми переписав headless-агент Claude Code після
завантаження визначень; назви — точні. Звірити схеми з сирим `tools/list`, коли з'явиться
MCP-клієнт у бекенді.

## 5. Що лишилось відкритим

- TTL і ротація токенів, scopes, поведінка refresh — під час реалізації OAuth.
- `Cookie: mcp-user` — запитати в підтримки або перевірити на `429`.
- Формат `displayRatio` для всіх категорій (кг, л, шт, пакування з кількох одиниць).
- Звідки брати контекст доставки в MVP без вибору магазину — рішення команди.

## 6. Доповнення 2026-11-21: самовивіз із магазину за замовчуванням

Перевірено живими викликами (лише читання) для рішення Етапу 1
([planning-validation-decisions.md](planning-validation-decisions.md), розділ 11):

- `silpo_list_branches` з `hasPickup: true` повертає 313 магазинів одним запитом (`limit: 500`).
  Найближчий до НаУКМА — вул. Сагайдачного, 41 (`branchId` `1edb6b34-6894-674e-9198-bf2cac88bd3a`).
- `silpo_get_time_slots` без `start` повертає і минулі слоти (`available: false`); з
  `start` = поточний час — 58 доступних слотів `SelfPickup` на ~2 доби, `meta.mayHaveMore: true`.
- Самовивіз: `serviceFee: 9`, `minOrderCost: 199`, `deliveryCost: null`.
- `silpo_find_products_batch` з `branchId`, `deliveryType: "SelfPickup"`, `timeslotStart`,
  `timeslotEnd` і `products: [...]` повертає товари з `price`, `displayRatio`, `available`.
- `displayRatio` буває і з пробілом, і без: `"10 шт"` / `"10шт"` — парсер має приймати обидва.
