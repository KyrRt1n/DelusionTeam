# Cooksi — Smart Meal Planning & Grocery Integration

[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20%20LTS-green.svg)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-336791.svg)](https://www.postgresql.org/)
[![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> **Personalized meal planning with real-time grocery price integration and dietary constraint validation.**

Cooksi helps users discover nutritionally balanced meal plans tailored to their dietary goals, constraints, and local grocery availability—with live pricing from supermarket catalogs through MCP integrations.

---

## 🎯 Core Features

- **Smart Meal Planning** — AI-powered suggestions based on user preferences, TDEE, and dietary constraints (allergies, restrictions, medical conditions)
- **Live Grocery Integration** — Real-time product availability and pricing from supermarket catalogs via MCP servers (starting with Silpo)
- **Nutritional Validation** — Automatic checking of meals against user-defined constraints (calorie budgets, macro ratios, allergen avoidance)
- **Budget-Aware Selection** — Meal plans respecting weekly/monthly spending limits with price-optimized ingredient sourcing
- **Confidence Scoring** — Visual indicators for ingredient sourcing reliability (confirmed catalog data vs. reference estimates vs. manual overrides)

---

## 🏗️ Architecture

```
Cooksi (monorepo)
├── frontend/          React SPA with Vite, TanStack Query, Tailwind CSS
├── backend/           Fastify + Prisma + PostgreSQL
└── docs/              Architecture, contracts, roadmap, team documentation
```

### Tech Stack

| Layer | Tech |
|-------|------|
| **Frontend** | React 18 + TypeScript (strict) + Vite + Tailwind CSS + TanStack Query + React Router |
| **Backend** | Node.js 20 LTS + Fastify + Prisma ORM + Zod validation |
| **Database** | PostgreSQL 15+ |
| **AI/MCP** | OpenAI-compatible LLM API + MCP TypeScript SDK |
| **Testing** | Vitest (unit/integration) + Playwright (e2e) |
| **Infrastructure** | Docker Compose + GitHub Actions |

For detailed architecture, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** 20 LTS or later
- **npm** 10+ (workspace support)
- **Docker** & **Docker Compose** (for local PostgreSQL)
- **Git**

### Development Setup

```bash
# 1. Clone and install
git clone https://github.com/cooksi/cooksi.git
cd cooksi
npm install

# 2. Set up environment
cp .env.example .env.local
# Edit .env.local with your MCP_SERVER_URL, LLM_API_KEY, etc.

# 3. Start the full stack
docker compose up --build

# 4. Seed database and run dev servers
npm run db:seed --workspace=backend
npm run dev

# Frontend runs at http://localhost:5173
# Backend API at http://localhost:3000
```

### Available Commands

```bash
# Development
npm run dev                           # Start frontend + backend in parallel

# Type checking & linting
npm run typecheck --workspaces        # TypeScript validation
npm run lint                          # ESLint across the monorepo
npm run lint:fix                      # Auto-fix formatting issues
npm run format                        # Prettier formatting

# Testing
npm run test --workspace=backend      # Unit/integration tests
npm run test --workspace=frontend     # Frontend component tests
npm run test:contract --workspace=backend  # MCP adapter contract tests
npm run test:e2e                      # End-to-end tests (Playwright)

# Database
npm run db:migrate --workspace=backend      # Apply migrations
npm run db:migrate:dev --workspace=backend  # Create new migration
npm run db:studio --workspace=backend       # Prisma Studio

# Build
npm run build --workspace=backend     # Backend production build
npm run build --workspace=frontend    # Frontend production build

# Complete verification (run before committing)
npm run verify
```

---

## 📚 Documentation

- **[Architecture & MVP](docs/ARCHITECTURE.md)** — System design, module map, MVP scope
- **[API Contracts](docs/API_CONTRACTS.md)** — Request/response schemas, error handling
- **[Business Rules](docs/COOKBOOK_CONSTRAINTS.md)** — Nutrition calculations, constraints, budget logic
- **[Roadmap](docs/04-roadmap-10-weeks.md)** — 10-week development plan with milestones
- **[Team Roles & Autonomy](docs/03-team-roles.md)** — Team structure, decision boundaries
- **[Agent Rules](AGENTS.md)** — Guidelines for autonomous AI agents working on this repository
- **[Current Status](SCRATCHPAD.md)** — Live task queue, blockers, and recent decisions

---

## 🔄 AI-Assisted Development

This project uses **autonomous AI agents** (Claude Code, Cursor, Copilot, etc.) to accelerate development. All agents must:

1. Read [`AGENTS.md`](AGENTS.md) before making changes
2. Check [`SCRATCHPAD.md`](SCRATCHPAD.md) for current focus and task queue
3. Follow strict autonomy boundaries (see section 1.2 in AGENTS.md for permission-gated actions)
4. Run `npm run verify` before claiming a task complete
5. Update SCRATCHPAD.md with results (Recent Decisions or Known Blockers)

See [`docs/05-ai-assisted-development.md`](docs/05-ai-assisted-development.md) for detailed AI development practices.

---

## 🧪 Testing

```bash
# Run all tests (recommended before committing)
npm run verify

# Watch mode for active development
npm run test --workspace=backend -- --watch

# Generate coverage report
npm run test:coverage --workspace=backend
```

Tests are co-located with source code using the `*.test.ts` naming convention.

---

## 🔐 Environment Variables

Create a `.env.local` file in the root (see `.env.example`):

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/cooksi

# MCP Catalog Provider
CATALOG_PROVIDER=mock              # or "silpo" for real integration
MCP_SERVER_URL=https://mcp.silpo.ua/mcp
MCP_OAUTH_CLIENT_ID=your_client_id
MCP_OAUTH_CLIENT_SECRET=your_secret

# LLM API
LLM_API_KEY=sk-...
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o

# Environment
NODE_ENV=development
PORT=3000
```

---

## 🛠️ Development Workflow

### Starting a New Task

1. Check [`SCRATCHPAD.md`](SCRATCHPAD.md) for current focus and task queue
2. Pick the first unfinished task (or create a feature branch for a new one)
3. Create a feature branch:
   ```bash
   git checkout -b feature/short-description
   ```
4. Make targeted changes (see [`AGENTS.md`](AGENTS.md) section 2 for token-efficient practices)
5. Run `npm run verify` locally
6. Commit with a clear message:
   ```bash
   git commit -m "feat: add user preference persistence"
   ```
7. Push and open a PR

### Commit Message Format

```
<type>: <short description in English>

<optional detailed body>
```

Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`

---

## 🤝 Contributing

This is a **public prototype**. Contributions are welcome, but please:

1. Read [`docs/03-team-roles.md`](docs/03-team-roles.md) to understand decision boundaries
2. Follow [`AGENTS.md`](AGENTS.md) guidelines (even for human contributors — it documents the project's philosophy)
3. Ensure `npm run verify` passes before opening a PR
4. Link any issues/tasks in the PR description

---

## 📋 Project Status

**Current Sprint:** Week 1 (Sept 11–18, 2026) — Repository skeleton & risk verification

**Milestones:**
- **M1** (Week 4): Working vertical slice (user → meal plan → add to cart)
- **M2** (Week 5): Real MCP integration demo
- **M3** (Week 7): Feature-complete MVP
- **M4** (Week 9): Code complete, ready for beta

See [`docs/04-roadmap-10-weeks.md`](docs/04-roadmap-10-weeks.md) for detailed timeline.

---

## ⚠️ Known Constraints

- **MVP scope:** Ukrainian market only (Silpo as primary grocery provider)
- **Nutrition data:** Mix of confirmed catalog data and reference estimates; manual overrides available but flagged
- **AI model:** Requires OpenAI-compatible API with structured output support (GPT-4o or equivalent)
- **Dietary restrictions:** Supported via constraints model; medical conditions require explicit user documentation

See [`docs/COOKBOOK_CONSTRAINTS.md`](docs/COOKBOOK_CONSTRAINTS.md) for full business rules and [`docs/06-risks-demo-and-dod.md`](docs/06-risks-demo-and-dod.md) for risk registry.

---

## 📄 License

This project is licensed under the **MIT License** — see [`LICENSE`](LICENSE) file for details.

---

## 📧 Contact & Support

- **Project Lead:** [@dmitry-cook](https://github.com/dmitry-cook) (placeholder)
- **Issues:** GitHub Issues tab
- **Discussions:** GitHub Discussions (for RFCs and architectural questions)

---

**Made with ❤️ for meal planning enthusiasts and their grocery budgets.**