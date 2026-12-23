# Data Model: Intelligence Center Ops

**Feature**: `012-intelligence-center-ops`

No new tables. This feature uses existing fields.

## Movie.publicationStatus

| Value | Meaning |
|-------|---------|
| `PENDING_REVIEW` | Agent-created; hidden from public catalogue/search |
| `PUBLIC` | Listed publicly |
| `REJECTED` | Hidden; not queued for approve-all |

**Change**: Daily agent creates MUST set `PENDING_REVIEW` explicitly (monthly + news catalogue already do).

## News agent status (read model)

From `getNewsAgentStatus`: `enabled`, `running`, `intervalMinutes`, `lastRunStatus`, `lastRunAt`, `nextRunAt`, `activeRunId`, `configError`, `summary`, `recentRuns`.

## AIUpdate / Conflicts

Unchanged; Needs Review remains PENDING updates.

## Frontend JobDefinition

`enabled: false` for all stub jobs — not persisted; code constant only.
