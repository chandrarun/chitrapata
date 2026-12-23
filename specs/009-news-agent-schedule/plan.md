# Implementation Plan: News Agent 10-Minute Schedule

**Branch**: `009-news-agent-schedule` | **Date**: 2026-10-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-news-agent-schedule/spec.md`

**Revision note**: Re-planned after `/speckit-analyze` — corrects lock wording (new Postgres lock row, not an existing Redis/Mongo lock), documents **two** Prisma models, maps run counters to current `NewsAgentStats`, and clarifies retry logging + SC-002 test approach.

## Summary

Update the **existing** C2A News Agent (`runNewsAgent` in `@chitrapata/intelligence`) so the API process schedules it after PostgreSQL connects: first run immediately when enabled with run-on-start, then every `NEWS_AGENT_INTERVAL_MINUTES` (target **10**). Persist every execution as `NewsAgentRun` (including lock-skipped ticks as `SKIPPED`), emit structured `[NEWS_AGENT]` logs, and expose an authenticated admin status endpoint (default **25** recent runs).

Prevent overlap with a **new** PostgreSQL `NewsAgentLock` row (TTL + stale reclaim) plus a process-local guard — there is **no** pre-existing distributed lock in the repo. Keep a single scheduler registration per process. Keep the site up when the agent is disabled or misconfigured. Do **not** add a second agent, MongoDB, or a new manual-run control (existing `/api/intelligence/run/news` and `/api/news/ingest` share the same lock/run-record path).

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js, ESM)

**Primary Dependencies**: Express (`apps/api`), Prisma + `@chitrapata/database`, `@chitrapata/intelligence` (`runNewsAgent`, news discovery), existing admin auth (`requireAdmin` / `requireAdminForMutations`)

**Storage**: PostgreSQL via Prisma. Original brief “MongoDB” maps to this store.

**Testing**: `tsx --test` via `pnpm test:intelligence`; fake timers for SC-002 interval alignment; lock/status/run persistence unit tests; API typecheck/build for touched packages.

**Target Platform**: Backend API process only (not browser/React).

**Project Type**: Monorepo — `apps/api` + `packages/intelligence` + `packages/database` migration.

**Performance Goals**: First sync ≤30s after DB readiness when enabled (SC-001); subsequent ticks every 10 minutes ±30s (SC-002); zero overlapping runs; status history default 25.

**Constraints**: Single `setInterval` registration per process; skip (no defer) when locked; invalid/missing interval disables agent only; no secrets/article bodies in logs; no new manual-run API; preserve existing article dedupe on restart.

**Scale/Scope**: One recurring news sync; wrap existing runner; **two** new Prisma models (`NewsAgentRun`, `NewsAgentLock`); one admin status route.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Constraint | Status | Notes |
|------------------------|--------|-------|
| I. Kannada-First Product Identity | Pass | No public-facing copy changes. |
| II. Data-Separated UI | Pass | Ops status via API only. |
| III. Differentiator Features First | Pass | Ops freshness for news; does not displace differentiators. |
| IV. Mobile-First Performance & PWA | Pass | Backend-only. |
| V. Accessible Cinematic Craft | Pass | No public UI. |
| Stack constraints | Pass | Existing TS/Express/Prisma. |
| Spec Kit workflow | Pass | specify → plan → tasks → implement. |
| “Backend … OUT OF SCOPE until explicitly requested” | Justified | Feature input explicitly requests backend schedule, persistence, admin status, tests. See Complexity Tracking. |

**Post-Phase 1 re-check**: Pass. Design stays in existing packages; lock is Postgres-only (no Redis); no unjustified new services.

## Project Structure

### Documentation (this feature)

```text
specs/009-news-agent-schedule/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── news-agent-status-api.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/api/src/
├── main.ts                         # after prisma.$connect → scheduleNewsAgentRuns
├── routes/intelligence.ts          # MANUAL path → shared lock/run wrapper
├── routes/news.ts                  # /news/ingest → same wrapper
└── routes/adminNewsAgent.ts        # GET /status (requireAdmin)

packages/intelligence/src/agent/
├── newsRunner.ts                   # wrap with run lifecycle + sourceResults
├── newsScheduler.ts                # env validate, single schedule, nextRunAt, status
├── newsAgentLock.ts                # Postgres NewsAgentLock acquire/release/reclaim
├── newsAgentLog.ts                 # [NEWS_AGENT] structured console helper
└── *.test.ts                       # schedule/lock/run/status tests

packages/database/prisma/
├── schema.prisma                   # NewsAgentRun + NewsAgentLock + enums
└── migrations/…                    # migration for both models

.env.example                        # NEWS_AGENT_ENABLED, RUN_ON_START, INTERVAL_MINUTES=10
```

**Structure Decision**: Extend existing monorepo API + intelligence (filmmaking agent + `scheduleIntelligenceRuns` patterns). No new app package.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Constitution backend-out-of-scope | Explicit feature request for backend schedule/status/tests | CLI-only cannot meet admin status + boot schedule acceptance |
| New `NewsAgentRun` (vs reuse `AgentRun`) | Needs STARTUP/SCHEDULED/MANUAL, SKIPPED, PARTIAL_SUCCESS, per-source JSON | Monthly `AgentRun` shape is film-period-centric |
| New `NewsAgentLock` (vs in-process only) | Spec needs skip-on-lock, stale reclaim after crash, shared MANUAL+SCHEDULED exclusion | In-process boolean alone fails crash recovery; no Redis in repo |
