# Research: News Agent 10-Minute Schedule

**Feature**: `009-news-agent-schedule`  
**Date**: 2026-10-09  
**Updated**: Post-analyze — lock is **new** Postgres row; counter mapping; retry logging scope; SC-002 fake timers.

## 1. Storage: PostgreSQL vs MongoDB

**Decision**: Persist `NewsAgentRun` and `NewsAgentLock` in **PostgreSQL via Prisma**. Treat brief “MongoDB” wording as this store.

**Rationale**: Entire Chitrapata stack already uses PostgreSQL; no Mongo client exists.

**Alternatives considered**: MongoDB for runs/locks — rejected. File-only `docs/news-agent-run.json` — rejected for status/history.

## 2. Scheduler placement and singleton registration

**Decision**: Call `scheduleNewsAgentRuns(prisma)` from `apps/api/src/main.ts` **after** `prisma.$connect()`, beside (not replacing) `scheduleIntelligenceRuns()`. Module-level “already scheduled” guard prevents duplicate `setInterval` on hot reload / double-call. Interval = `NEWS_AGENT_INTERVAL_MINUTES * 60_000`. `NEWS_AGENT_RUN_ON_START=true` → first tick with `triggerType=STARTUP` immediately after init.

**Rationale**: Spec FR-004/005/007; existing intelligence boot pattern.

**Alternatives considered**: Browser cron — rejected. Separate worker — rejected (no infra). OS cron only — rejected (no in-app `nextRunAt`).

## 3. Interval configuration and invalid values

**Decision**: Parse `NEWS_AGENT_ENABLED`, `NEWS_AGENT_RUN_ON_START`, `NEWS_AGENT_INTERVAL_MINUTES`. When enabled, interval MUST be a positive integer. Missing/invalid → do not schedule, log `CONFIG_INVALID`, keep API up; **no silent fallback to 10**. `.env.example` documents `10`.

**Rationale**: Clarification 2026-10-09.

**Alternatives considered**: Hard-fail process — rejected. Silent default 10 — rejected.

## 4. Overlap policy: skip vs defer

**Decision**: Skip ticks while lock held; no catch-up queue; always persist `SKIPPED` + structured log.

**Rationale**: Clarifications; SC-004.

**Alternatives considered**: Defer-once / log-only skip — rejected.

## 5. Locking — new Postgres row (not “existing” lock)

**Decision**: **Create** `NewsAgentLock` (fixed id e.g. `news-agent`) with `holderRunId`, optional `holderProcessId`, `acquiredAt`, `expiresAt` (default TTL **45 minutes**). Conditional acquire; reclaim when `now > expiresAt` (log `LOCK_STALE_RECLAIMED`); release in `finally`. Add process-local guard for same-process races. Spec phrases like “existing distributed lock” mean “cross-process mutual exclusion for this agent” — **codebase has no prior news lock**; filmmaking’s in-process boolean is insufficient alone for FR-015.

**Rationale**: Stale recovery + MANUAL/SCHEDULED sharing; no Redis; analyze finding I1.

**Alternatives considered**:
- In-process only — rejected as sole mechanism (crash leaves RUNNING/stuck).
- Redis/BullMQ — rejected (not in repo).
- `pg_try_advisory_lock` — viable; lock **row** preferred for status visibility and TTL.

## 6. Run persistence and counter mapping

**Decision**: New `NewsAgentRun` (do not overload `AgentRun` / `FilmmakingAgentRun`). Map current `NewsAgentStats` as follows:

| NewsAgentRun field | Source (`NewsAgentStats` / pipeline) |
|--------------------|--------------------------------------|
| `sourcesAttempted` | `sourcesCollected` (or per-source attempts when instrumented) |
| `sourcesSucceeded` / `sourcesFailed` | Derived from per-source `sourceResults` |
| `itemsDiscovered` | `fetched` |
| `itemsProcessed` | `extracted` (or processed loop count) |
| `newArticles` | `created` |
| `duplicates` | `duplicates` |
| `rejected` | `rejectedSource` |
| `newEvents` | **0** this feature (no calendar-event ingest in `runNewsAgent`) |
| `updatedEvents` | **0** (same) |
| `newConfirmations` | **0** (same) |
| article updates | Fold into summary via `updated` → may surface in `errorSummary`/logs or extend status summary later; column set keeps `updatedEvents` at 0 unless calendar wiring is added later |

Status: all sources ok → `SUCCESS`; mix → `PARTIAL_SUCCESS`; all fail/fatal → `FAILED`; lock busy → `SKIPPED` (never `RUNNING`).

**Rationale**: Analyze A2; avoid inventing event/confirmation semantics the pipeline does not produce.

**Alternatives considered**: Drop unused columns — rejected (spec FR-009 lists them; store zeros). Wire calendar events in this feature — rejected (out of scope).

## 7. Structured logging and retries

**Decision**: `newsAgentLog(event, fields)` → `[NEWS_AGENT] [ISO-UTC] EVENT` via `console` (project convention). Required events: `CONFIG_INVALID`, `SCHEDULER_STARTED`, `RUN_STARTED`, `SOURCE_COMPLETED`, `SOURCE_FAILED`, `RUN_COMPLETED`, `RUN_SKIPPED`, `LOCK_STALE_RECLAIMED`. **`RETRY` / `RETRY_EXHAUSTED`**: emit **only if** a fetch/source attempt actually retries (e.g. transient HTTP); if the pipeline has no retry loop, omit those events rather than fabricating them. Never log bodies, tokens, or sensitive headers.

**Rationale**: Analyze A1; FR-011 content without false telemetry.

**Alternatives considered**: Always log RETRY with count 0 — rejected (noise). Introduce pino — rejected (YAGNI).

## 8. Status API

**Decision**: `GET /api/admin/news-agent/status` under `requireAdmin`. Payload per contract: `enabled`, `running`, `intervalMinutes`, last run, `nextRunAt`, `summary`, `recentRuns` default **25** (clamp 1–50), `configError` when misconfigured. Unauthorized → 401/403. No new POST run endpoint.

**Rationale**: FR-013/014/019; filmmaking admin pattern.

**Alternatives considered**: Public `/intelligence/news/stats` — rejected (article stats / public).

## 9. Deduplication on restart

**Decision**: Always call existing `runNewsAgent` dedupe (`sourceUrl` / normalized headline). Tests assert re-run does not inflate article counts for identical items.

**Rationale**: FR-017 / SC-007.

## 10. Testing strategy (incl. SC-002)

**Decision**: Unit tests for env validation, single schedule guard, skip→SKIPPED, status shape, stale reclaim, PARTIAL_SUCCESS. **SC-002**: use injectable/fake timers to assert next scheduled fire ≈ `intervalMinutes * 60_000` (±30s tolerance expressed as ms in test). Optional: assert `GET /api/health` still 200 when agent misconfigured (SC-008). Run `pnpm test:intelligence` + package typecheck/build.

**Rationale**: Analyze G1/G2; FR-018.

**Alternatives considered**: Real 10-minute sleep in CI — rejected.
