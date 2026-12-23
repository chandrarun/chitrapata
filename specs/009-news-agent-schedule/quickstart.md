# Quickstart: News Agent 10-Minute Schedule

**Feature**: `009-news-agent-schedule`  
**Goal**: Validate schedule, Postgres lock + run persistence, skip-on-lock, structured logs, and admin status.

## Prerequisites

- `pnpm install` from repo root
- PostgreSQL up; Prisma migration applied for **`NewsAgentRun` and `NewsAgentLock`**
- Admin credentials for status API
- See [data-model.md](./data-model.md) and [contracts/news-agent-status-api.md](./contracts/news-agent-status-api.md)

## Configuration

```env
NEWS_AGENT_ENABLED=true
NEWS_AGENT_RUN_ON_START=true
NEWS_AGENT_INTERVAL_MINUTES=10
```

Dev-only shorter interval (e.g. `1`) is allowed for manual tick checks; production target remains `10`. Invalid values must disable the agent without crashing the API (no silent fallback).

## Setup

```bash
pnpm --filter @chitrapata/database exec prisma migrate deploy
# or project-equivalent migrate command

pnpm --filter @chitrapata/api dev
# or root monorepo dev script that boots the API
```

## Validation scenarios

### 1. Startup run + interval (SC-001 / SC-002)

1. Start API with env above.
2. Within ~30s of DB connect: `[NEWS_AGENT]` `RUN_STARTED` with `trigger=STARTUP` and a `NewsAgentRun` that reaches a terminal status.
3. Scheduler logs interval once (no duplicate registration on reload).
4. Admin `GET /api/admin/news-agent/status` → `enabled=true`, `intervalMinutes=10`, `recentRuns.length ≥ 1`, `nextRunAt` ≈ now+10m when known.
5. Automated tests should use fake timers to assert next fire ≈ `intervalMinutes * 60_000` (±30s / equivalent ms tolerance).

### 2. Overlap skip (SC-004)

1. Hold lock / force long run.
2. Fire scheduled tick or existing `POST /api/intelligence/run/news`.
3. Expect no second pipeline; durable `SKIPPED` row; skip log with `runId`; `409` on MANUAL when busy.

### 3. Partial / failed sources (SC-005)

1. Fail one source in a multi-source run.
2. Expect `PARTIAL_SUCCESS` (or `FAILED` if all fail), `sourceResults` + `SOURCE_FAILED` log — never `SUCCESS`.

### 4. Misconfiguration + health (SC-008)

1. `NEWS_AGENT_ENABLED=true` with invalid/missing interval.
2. Restart → API listens; agent not scheduled; `CONFIG_INVALID` / status `configError`.
3. `GET /api/health` still returns success while agent is disabled/misconfigured.

### 5. Stale lock reclaim (FR-015)

1. Insert/expire a `NewsAgentLock` row with past `expiresAt`.
2. Next run reclaims lock (`LOCK_STALE_RECLAIMED`) and proceeds.

### 6. Restart dedupe (SC-007)

1. Complete a successful ingest.
2. Restart and run again.
3. Duplicate counters rise; identical article/event counts do not double.

### 7. Auth (FR-014)

1. Unauthenticated `GET /api/admin/news-agent/status` → `401`/`403`.

## Automated checks

```bash
pnpm test:intelligence
# typecheck/build for @chitrapata/intelligence, @chitrapata/api, @chitrapata/database
```

## Done when

- [ ] Three env vars documented and read at runtime
- [ ] Startup + recurring schedule from API only; single registration
- [ ] Every attempt leaves terminal `NewsAgentRun` (including `SKIPPED`)
- [ ] `NewsAgentLock` acquire/release/stale reclaim works
- [ ] Admin status matches live scheduler + DB (default 25 history)
- [ ] Health remains up when agent misconfigured/fails
- [ ] FR-018 tests and build checks pass
