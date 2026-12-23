# Contract: News Agent Status API

**Feature**: `009-news-agent-schedule`  
**Auth**: Admin only (`requireAdmin`)  
**Base**: `/api/admin/news-agent`

## GET `/status`

Returns live scheduler + last-run summary + recent history.

### Query

| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `limit` | integer | `25` | Clamp to `[1, 50]` |

### Response `200`

```json
{
  "data": {
    "enabled": true,
    "running": false,
    "intervalMinutes": 10,
    "lastRunStatus": "SUCCESS",
    "lastRunAt": "2026-10-09T10:00:00.000Z",
    "lastRunCompletedAt": "2026-10-09T10:00:15.000Z",
    "nextRunAt": "2026-10-09T10:10:00.000Z",
    "activeRunId": null,
    "configError": null,
    "summary": {
      "sourcesAttempted": 5,
      "sourcesSucceeded": 5,
      "sourcesFailed": 0,
      "itemsDiscovered": 20,
      "itemsProcessed": 18,
      "newArticles": 3,
      "newEvents": 0,
      "updatedEvents": 0,
      "newConfirmations": 0,
      "duplicates": 8,
      "rejected": 2
    },
    "recentRuns": [
      {
        "runId": "…",
        "triggerType": "SCHEDULED",
        "status": "SUCCESS",
        "startedAt": "2026-10-09T10:00:00.000Z",
        "completedAt": "2026-10-09T10:00:15.000Z",
        "durationMs": 15000,
        "sourcesSucceeded": 5,
        "sourcesFailed": 0,
        "newArticles": 3,
        "duplicates": 8,
        "errorSummary": null
      }
    ]
  }
}
```

### Field rules

- Values MUST come from env validation, `NewsAgentLock` / scheduler state, and `NewsAgentRun` rows — never hardcoded samples.
- Misconfigured/disabled: `enabled=false`, `intervalMinutes` may be `null`, `configError` set, `nextRunAt` null; `recentRuns` still returned if any.
- `running` true only while a non-SKIPPED run holds the lock.
- `recentRuns` ordered by `startedAt` desc; length ≤ `limit`.
- `newEvents` / `updatedEvents` / `newConfirmations` are **0** until calendar/event ingest is wired (see data-model.md).

### Errors

| Status | When |
|--------|------|
| `401` / `403` | Unauthenticated / not admin (must be covered by tests) |
| `500` | Unexpected server error |

## Existing manual triggers (shared lock; no new endpoint)

| Method | Path | Notes |
|--------|------|-------|
| `POST` | `/api/intelligence/run/news` | `triggerType=MANUAL` |
| `POST` | `/api/news/ingest` | `triggerType=MANUAL` |

When locked: persist `SKIPPED`; prefer HTTP `409`; do not overlap.

## Out of contract

- New `POST …/run` or stop endpoints
- Public unauthenticated agent ops payloads
