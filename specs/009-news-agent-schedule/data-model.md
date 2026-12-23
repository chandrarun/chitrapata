# Data Model: News Agent 10-Minute Schedule

**Feature**: `009-news-agent-schedule`  
**Store**: PostgreSQL (Prisma)  
**Date**: 2026-10-09  
**Updated**: Post-analyze — two models; counter mapping from `NewsAgentStats`; lock is new.

## Entities

### NewsAgentRun

One attempt to synchronize Kannada cinema news (including lock-skipped attempts).

| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID (PK) | Public `runId` |
| `triggerType` | enum | `STARTUP` \| `SCHEDULED` \| `MANUAL` |
| `status` | enum | `RUNNING` \| `SUCCESS` \| `PARTIAL_SUCCESS` \| `FAILED` \| `SKIPPED` |
| `startedAt` | DateTime (UTC) | Set on create |
| `completedAt` | DateTime? (UTC) | Required for all terminal statuses |
| `durationMs` | Int? | Set when finished (`SKIPPED` may be ~0) |
| `sourcesAttempted` | Int | default 0 — map from `sourcesCollected` / sourceResults length |
| `sourcesSucceeded` | Int | default 0 — count of successful `sourceResults` |
| `sourcesFailed` | Int | default 0 — count of failed `sourceResults` |
| `itemsDiscovered` | Int | default 0 — map from `fetched` |
| `itemsProcessed` | Int | default 0 — map from `extracted` |
| `newArticles` | Int | default 0 — map from `created` |
| `newEvents` | Int | default **0** (pipeline does not create calendar events in this feature) |
| `updatedEvents` | Int | default **0** (same) |
| `newConfirmations` | Int | default **0** (same) |
| `duplicates` | Int | default 0 — map from `duplicates` |
| `rejected` | Int | default 0 — map from `rejectedSource` |
| `errorSummary` | Text? | Sanitized; no secrets |
| `sourceResults` | Json | `SourceResult[]` |
| `createdAt` | DateTime | Audit |

**Indexes**: `startedAt` desc; `status`; optional `(status, startedAt)` for active-run queries.

**Validation**:
- `SKIPPED` MUST be created terminal (set `completedAt` immediately) — never linger as `RUNNING`.
- Terminal statuses MUST set `completedAt`.
- `errorSummary` / `sourceResults[].errorMessage` MUST NOT contain credentials, tokens, or auth headers.
- Zero sources configured: still finalize with accurate zeros / skip totals (edge case).

### SourceResult (embedded JSON)

| Field | Type | Notes |
|-------|------|-------|
| `sourceName` | string | Stable label |
| `status` | string | `SUCCESS` \| `FAILED` \| `SKIPPED` |
| `startedAt` | ISO-8601 UTC | |
| `completedAt` | ISO-8601 UTC? | |
| `itemsFetched` | number | |
| `itemsProcessed` | number | |
| `errorMessage` | string? | Sanitized |

### NewsAgentLock (new — not pre-existing)

Cross-process mutual exclusion for news agent runs.

| Field | Type | Notes |
|-------|------|-------|
| `id` | string (PK) | Fixed key e.g. `news-agent` |
| `holderRunId` | string? | Active `NewsAgentRun.id` |
| `holderProcessId` | string? | Optional instance id |
| `acquiredAt` | DateTime? (UTC) | |
| `expiresAt` | DateTime? (UTC) | Stale when `now > expiresAt` |
| `updatedAt` | DateTime | |

**Rules**:
- Acquire only if unlocked or expired (stale reclaim → log `LOCK_STALE_RECLAIMED`).
- Release when `holderRunId` matches.
- TTL default **45 minutes** (not the 10-minute schedule interval).

### SchedulerState (in-process, not persisted)

| Field | Notes |
|-------|-------|
| `enabled` | Env + validation |
| `intervalMinutes` | Validated int or null if disabled/misconfigured |
| `running` | Lock held / active non-SKIPPED run |
| `nextRunAt` | ISO UTC when known |
| `configError` | Safe message when misconfigured |
| `scheduled` | Whether interval was registered |

## State transitions

```text
[attempt begins]
    ├─ lock busy → NewsAgentRun(SKIPPED, completedAt=now) → done
    └─ lock acquired → NewsAgentRun(RUNNING)
            ├─ all attempted sources succeed → SUCCESS
            ├─ some succeed, some fail → PARTIAL_SUCCESS
            ├─ all fail or fatal exception → FAILED
            └─ finally: release lock; never leave RUNNING if finalization possible
```

## Relationships

- `NewsAgentRun` aggregates only; pipeline still writes `NewsArticle` via existing dedupe.
- `NewsAgentLock.holderRunId` logically references the active run (hard FK optional for reclaim simplicity).

## Mapping note (article updates)

`NewsAgentStats.updated` (existing article refreshes) is **not** the same as `updatedEvents`. Prefer reflecting article updates in logs/summary text if needed; keep `updatedEvents=0` unless a later feature wires cinema-calendar events into the news agent.
