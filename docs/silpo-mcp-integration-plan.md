# План підключення офіційного Silpo MCP

- Статус: чернетка для обговорення командою
- Дата: 2026-11-20
- Пов'язані документи: [ADR-0006](adr/0006-store-catalog-port-mock-first.md),
  [02-architecture-and-mvp.md](02-architecture-and-mvp.md), [ARCHITECTURE.md](ARCHITECTURE.md)

## 1. Що відомо про Silpo MCP

Використовуємо **офіційний** сервер «Сільпо» (документація:
<https://ai-factory.silpo.ua/docs/mcp>). Неофіційний npm-пакет `silpo-mcp` працює через
внутрішнє storefront-API сайту й нам не підходить.

| Параметр | Значення |
| --- | --- |
| Endpoint | `https://mcp.silpo.ua/mcp`, транспорт Streamable HTTP |
| Клієнт для Node.js | `@modelcontextprotocol/sdk`, `StreamableHTTPClientTransport` з `authProvider` |
| Авторизація | OAuth 2.1 + PKCE (`S256`), issuer `https://mcp.silpo.ua` |
| Ендпоінти OAuth | `/authorize`, `/token` (також revocation), `/register` |
| Реєстрація клієнта | Dynamic Client Registration (`POST /register`); окремо реєструвати застосунок не треба |
| Grant types | `authorization_code`, `refresh_token` |
| Вхід користувача | `auth.silpo.ua`: телефон + SMS OTP або пароль |
| Токени | бекенд отримує лише MCP-токен; персональний Silpo JWT не залишає інфраструктуру «Сільпо» |
| Помилки | `401 invalid_token` → refresh або повторний OAuth; `403` → немає доступу до tool; `429` → exponential backoff |

**Ключове обмеження:** за документацією всі інструменти вимагають входу в акаунт «Сільпо»;
анонімний доступ не описаний. Отже, кожен користувач Cooksi має **прив'язати свій акаунт
«Сільпо»** окремо від входу через GitHub (ADR-0005 не змінюється).

### Інструменти, потрібні Cooksi (з 40)

| Задача | Інструменти |
| --- | --- |
| Пошук товарів | `silpo_find_products_batch` (до 30 позицій за виклик) |
| Деталі, склад, харчова цінність | `silpo_get_product_details` |
| Заміни | `silpo_get_replacements`, `silpo_get_similar_products` |
| Локація і магазин | `silpo_find_address`, `silpo_get_available_delivery_types`, `silpo_list_branches` |
| Кошик (Post-MVP) | `silpo_get_my_shopping_cart`, `silpo_create_shopping_cart`, `silpo_add_cart_products`, `silpo_update_cart_products` (старий `silpo_add_or_update_cart_products` — deprecated) |

### Правила використання

- Заборонено використовувати MCP для порівняння цін між мережами та масового збору цін
  чи асортименту.
- Діяти лише від імені користувача, який сам авторизувався; токени зберігати на сервері.
- Конкретні rate limits не опубліковані.

### Невідомо (з'ясовує spike)

- Формат цін (гривні чи копійки), поля фасування та одиниць, вагові товари.
- Scopes, час життя access/refresh токенів, ротація refresh-токенів.
- Правила redirect URI (чи дозволено `localhost`).
- Схеми аргументів більшості інструментів — лише через `tools/list` після входу.
- Розбіжність enum `deliveryType` між `silpo_get_available_delivery_types` і
  `silpo_create_shopping_cart`.
- Як бекенд має передавати `Cookie: mcp-user={userId}` для лімітів.

## 2. Наслідки для коду

1. **Порт створюється один раз на застосунок.** `createCatalogPort()` викликається при старті
   (`backend/src/app.ts`), а Silpo потребує токен конкретного користувача. Потрібна фабрика на
   запит (`catalogFor(userId)`) або постачальник токенів у адаптері.
2. **Потрібен `branchId`.** Без нього не працює навіть пошук, а вибір магазину — Post-MVP.
   Варіанти для MVP: магазин за замовчуванням зі змінної середовища або мінімальний вибір
   магазину.
3. **Зберігання токенів.** Нова модель Prisma та міграція (токени зашифровані).
4. **Нові ендпоінти** підключення / callback / відключення Silpo та нові коди помилок.

Пункти 2–4 змінюють `schema.prisma`, `.env.example` і публічний API-контракт — потрібен явний
дозвіл команди (CLAUDE.md, «Hard prohibitions»). Рішення фіксуються в ADR-0008.

## 3. План за етапами і ролями

### Етап 0. Spike (2–3 дні) — Олександр (Integration owner)

- Підключитися через Claude Code і увійти своїм акаунтом:
  `claude mcp add --transport http silpo https://mcp.silpo.ua/mcp`.
- Вивантажити `tools/list`; записати реальні відповіді пошуку, деталей і замін у
  `backend/src/infra/catalog/__fixtures__/`.
- Описати результати в `docs/silpo-mcp-spike.md` (пункти з розділу «Невідомо»).
- Підготувати ADR-0008 «Прив'язка акаунта Сільпо» та оновити ADR-0006.

### Етап 1. Рішення на зустрічі — вся команда

- Дозвіл на нову модель у `schema.prisma`, нові ендпоінти, нові змінні в `.env.example`.
- Джерело `branchId` для MVP.
- Записати в `docs/planning-validation-decisions.md`.

### Етап 2. Реалізація (паралельно)

**Олександр — MCP/OAuth**

- `SilpoMcpAdapter`: MCP-клієнт, Zod-схеми відповідей, мапінг у `ProductMatch` /
  `ProductDetails`, помилки через `errors.ts`, тайм-аути, backoff на 429.
- OAuth: DCR, PKCE, refresh, повторне підключення на `401 invalid_token`.
- `npm run test:contract` для `SilpoMcpAdapter` на записаних відповідях (закриває blocker
  з ADR-0006).
- `/api/health` показує провайдера `silpo`.

**Артем — база даних і профіль**

- Модель зв'язку «користувач ↔ акаунт Сільпо» та міграція: зашифровані токени, `expiresAt`,
  `clientId`.
- Ендпоінти підключення та відключення Silpo в профілі.
- Магазин: значення за замовчуванням або `/api/branches` через `silpo_list_branches`
  (таблиця `StoreSelection` уже існує).

**Вадим — планувальник, каталог, кошик**

- Перевести `CatalogMatcher` і `BasketService` на порт, створений на запит.
- Пакети по 30 позицій, перерахунок одиниць і реальних фасувань, вагові товари, `inStock`.
- Харчова цінність з `silpo_get_product_details` → `source: product`; якщо даних немає —
  `unknown` (нічого не вигадуємо).
- Заміни через `silpo_get_replacements`.
- Запис у кошик — Post-MVP, лише з `requiresConfirmation: true` (Safe-Write).

**Михайло — фронтенд**

- Кнопка «Підключити Сільпо» в профілі, статус підключення, сторінка повернення після входу.
- Стани помилок: «сесія Сільпо закінчилась, підключіть знову», «Сільпо недоступне,
  показуємо демо-дані».
- Позначка джерела даних і часу перевірки ціни у списку покупок.

### Етап 3. Перевірка і демо — Олександр (QA), Вадим допомагає

- CI та e2e лишаються на `CATALOG_PROVIDER=mock` без мережі.
- Ручний чек-лист живого сценарію з реальним акаунтом.
- План Б на демо: перемкнути `CATALOG_PROVIDER` на `mock`.
- Оновити `API_CONTRACTS.md`, `technical-contracts.md`, `ARCHITECTURE.md`,
  `requirements-digest.md`.

### Залежності

- Етап 0 блокує все інше.
- Модель від Артема блокує OAuth Олександра.
- Адаптер Олександра блокує роботу Вадима на живих даних; до того Вадим працює на записаних
  відповідях.
- Михайло може починати UI одразу на заглушках.

## 4. Джерела

- Документація Silpo MCP: <https://ai-factory.silpo.ua/docs/mcp>
- OAuth-метадані: <https://mcp.silpo.ua/.well-known/oauth-authorization-server>
- dev.ua: <https://dev.ua/news/mcp-silpo-1787057670>
- mezha.ua: <https://mezha.ua/articles/silpo-zapustiv-mcp-server-dlya-pid-yednannya-claude-chatgpt-i-storonnih-agentiv-yak-ce-pracyuye-315092/>
- Неофіційний пакет `silpo-mcp` (не використовуємо): <https://socket.dev/npm/package/silpo-mcp>
