# ಚಿತ್ರಪಟ — Chitrapata

**ಸಿನಿಮಾದಿಂದ ಪ್ರೇಕ್ಷಕರಿಗೆ** / **Connecting Cinema to Audience**

Phase 1 foundation: Kannada cinema discovery PWA + PostgreSQL API.

## Monorepo

```text
apps/web     React + Vite + Tailwind + i18n + PWA
apps/api     Express + Prisma (REST)
packages/database      Prisma schema + seed
packages/intelligence  Chitrapata Cinema Intelligence Agent
packages/types         Shared Zod helpers
```

## Prerequisites

- Node.js 20+
- pnpm 9+ (`npm install -g pnpm`)
- PostgreSQL 14+ (local service)

## Setup

```bash
cp .env.example .env
# IMPORTANT: set DATABASE_URL to your real Postgres password, e.g.
# postgresql://postgres:YOUR_PASSWORD@localhost:5432/chitrapata?schema=public

pnpm install
pnpm db:generate

# Create DB once (PowerShell example):
# & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -c "CREATE DATABASE chitrapata;"

pnpm db:migrate
pnpm db:seed
```

Without a working `DATABASE_URL`, the **web app still runs** using the local mock data fallback (Phase 1 demo). Start the API after Postgres is configured for full DB-backed responses.

## Run

```bash
pnpm dev:web    # http://localhost:5173  (works with mock fallback)
pnpm dev:api    # http://localhost:3001/api/health  (needs Postgres)
```

Or both: `pnpm dev`

## Docs

- [ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [DATABASE.md](./docs/DATABASE.md)
- [API.md](./docs/API.md)
- [I18N.md](./docs/I18N.md)
- [PWA.md](./docs/PWA.md)
- [TMDB.md](./docs/TMDB.md) — import real Kannada movies
- [intelligence-agent.md](./docs/intelligence-agent.md) — Monthly Film Intelligence Agent
- [daily-release-theatre.md](./docs/daily-release-theatre.md) — Daily Release & Theatre Intelligence

## Phase 1 scope

Includes: Home, Movies, People, News, Gallery, Calendar, Search, bilingual UI, PWA shell, seed data, **Chitrapata Cinema Intelligence Agent** (monthly discovery → verify → evidence → proposals), Intelligence Center at `/admin/intelligence`.

Does **not** include: auth/login, community features, payments, hourly/daily monitoring (architecture ready).
