# Cooksi

Вебзастосунок, який перетворює «що приготувати?» на готовий список покупок. Користувач задає бюджет,
кількість порцій, час, кухонну техніку, харчову ціль і алергени. Cooksi підбирає до двох страв на день,
зіставляє інгредієнти з товарами магазину й показує список покупок цілими упаковками: суму, залишки
продуктів і перевищення бюджету. Працює з тестовим каталогом або з реальним каталогом «Сільпо» через
офіційний MCP.

> Інформація про продукти й поживність орієнтовна і не є медичною порадою.

## Можливості

- Вхід через GitHub, профіль із параметрами за замовчуванням і розрахунком калорій та БЖВ.
- Майстер плану: магазин → умови → обмеження → перевірка.
- До 2 страв на день з урахуванням техніки, часу й алергенів; «Інша страва» пропонує до 3 альтернатив.
- Рецепт покроково, поживність із джерелом (`product` / `reference_estimate` / `unknown`), попередження про склад.
- Список покупок цілими упаковками, одна спроба здешевити, автоматичні й ручні заміни товарів.
- Копіювання, Telegram і друк списку; збереження планів у «Моїх планах».

Ціни, калорії й алергени рахує лише детермінований код; LLM може тільки запропонувати чернетку рецепта,
яку перевіряє валідатор ([ADR-0007](docs/adr/0007-llm-draft-only-deterministic-validation.md)).

**Не входить у поточну версію:** запис у справжній кошик «Сільпо» й оплата, доставка й геолокація,
облік домашніх запасів, інші способи входу.

## Стек

React + TypeScript + Vite · Fastify + Zod · PostgreSQL + Prisma · npm workspaces · Vitest.
Docker не потрібен ([ADR-0008](docs/adr/0008-local-runtime-without-docker.md)).

## Вимоги

| Інструмент | Версія |
| --- | --- |
| Node.js | ≥ 20.19 (перевірено на 24.x) |
| npm | ≥ 10 |
| PostgreSQL | ≥ 15, локально на порту 5432 |
| GitHub OAuth App | для входу (див. нижче) |

## Запуск

```bash
git clone https://github.com/KyrRt1n/DelusionTeam.git && cd DelusionTeam
createdb cooksi
cp backend/.env.example backend/.env    # заповніть DATABASE_URL і GITHUB_* (див. нижче)
npm run setup                           # залежності, Prisma Client, міграції, демо-дані
npm run dev                             # backend :3000 і frontend :5173 разом
```

Відкрийте http://localhost:5173/ і натисніть «Увійти через GitHub». Щоб не заповнювати профіль вручну,
у параметрах оберіть «Швидке заповнення» → «Студент» або «Спортсмен».

Перевірка backend:

```bash
curl http://localhost:3000/api/health   # {"status":"ok","provider":"mock","db":true}
```

`"db": false` означає, що PostgreSQL недоступний або `DATABASE_URL` невірний. Помилка `P1010` під час
`npm run setup` — неправильний користувач у `DATABASE_URL`.

### Вхід через GitHub

1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App.
2. Homepage URL: `http://localhost:5173/`, Authorization callback URL: `http://localhost:3000/api/auth/github/callback`.
3. Скопіюйте Client ID, створіть Client Secret і впишіть їх у `backend/.env`.

Один OAuth App підходить для всіх користувачів. Без нього сервер запускається, але вхід повертає `503`.

### Змінні оточення

Усі змінні з поясненнями — у [`backend/.env.example`](backend/.env.example). Файл `backend/.env` ігнорується Git.

| Змінна | Обов'язкова | Призначення |
| --- | --- | --- |
| `DATABASE_URL` | так | рядок підключення PostgreSQL, напр. `postgresql://postgres:secret@localhost:5432/cooksi` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | так | OAuth App для входу |
| `AUTH_SESSION_SECRET` | так | випадковий рядок ≥ 32 символів для підпису сесії |
| `GITHUB_CALLBACK_URL`, `APP_FRONTEND_URL` | ні | значення за замовчуванням підходять для локального запуску |
| `PORT` | ні | порт backend, за замовчуванням 3000 |
| `CATALOG_PROVIDER` | ні | `mock` (за замовчуванням) або `silpo` |
| `SILPO_*` | лише для `silpo` | прив'язка акаунта «Сільпо» ([ADR-0009](docs/adr/0009-silpo-account-linking.md)) |
| `COOKSI_CODEX_*` | ні | генерація страв через Codex ([опис](docs/codex-menu-generation.md)) |
| `DEMO_LOGIN` | ні | вхід у демо-акаунти через API `POST /api/auth/demo`; ніколи не працює за `NODE_ENV=production` |

Без `SILPO_*` застосунок працює з тестовим каталогом, позначеним в інтерфейсі як «демо-дані».

### Демо-дані

`npm run setup` запускає seed автоматично; окремо — `npm run db:seed --workspace=backend` (повторний
запуск перезаписує лише демо-акаунти). Seed створює «Демо-студента» і «Демо-спортсмена» з
параметрами та збереженими планами ([`seedDemoData.ts`](backend/src/infra/db/seedDemoData.ts)).

## Команди

| Команда | Що робить |
| --- | --- |
| `npm run dev` | backend і frontend разом |
| `npm run verify` | lint, typecheck, усі тести й контрактні тести каталогу |
| `npm run test` | лише тести (Vitest, обидва workspace) |
| `npm run lint` / `npm run typecheck` | окремі перевірки |
| `npm run db:migrate --workspace=backend` | застосувати міграції |
| `npm run db:seed --workspace=backend` | демо-дані |
| `npm run db:studio --workspace=backend` | переглянути базу в Prisma Studio |

Тести не ходять у мережу й не змінюють базу. Стратегія — [docs/testing-strategy.md](docs/testing-strategy.md).

## Структура

```
backend/src/
  http/        маршрути й Zod-схеми
  domain/      бізнес-логіка без Fastify/Prisma
  infra/       auth, catalog (mock, Сільпо MCP), db, llm
backend/prisma/   schema.prisma і міграції
frontend/src/     pages, components, features, app (маршрути)
docs/             архітектура, контракти, ADR
scripts/dev.mjs   спільний запуск backend і frontend
```

## Документація

- [Архітектура](docs/ARCHITECTURE.md) і [ADR](docs/adr/README.md)
- [API-контракти](docs/API_CONTRACTS.md), [технічні контракти](docs/technical-contracts.md)
- [Бізнес-правила](docs/COOKBOOK_CONSTRAINTS.md)
- [Вимоги й критерії приймання](docs/requirements-and-scenarios/requirements.md)
- [Правила для AI-асистентів](CLAUDE.md), [AGENTS.md](AGENTS.md)

## Команда

| Учасник | Зона відповідальності |
| --- | --- |
| Михайло Пулов | продукт, UX, frontend |
| Артем Волощенко | профіль, магазини, база даних |
| Вадим Дудар | планувальник, каталог, ШІ в продукті |
| Олександр Ображей | Сільпо MCP, тести, CI, реліз |

## Навчальні матеріали

Курсовий проєкт. Матеріали практичних:
[концепція](docs/01-project-concept.md) ·
[аудиторія й ціннісна пропозиція](docs/audience-and-value-proposition.md) ·
[вимоги й сценарії](docs/requirements-and-scenarios/README.md) ·
[аналіз вимог](docs/requirements-digest.md) ·
[промпти](prompts/) ·
[AI-журнал](docs/ai-log/) ·
[звіт про тестування](docs/testing-report.md).
