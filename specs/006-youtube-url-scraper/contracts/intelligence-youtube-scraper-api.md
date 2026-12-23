# Contract: Intelligence YouTube Scraper API + UI

**Feature**: 006-youtube-url-scraper  
**Date**: 2026-10-03

Admin-authenticated Intelligence Center endpoints for year kickstart with live progress and Stop.

## POST `/intelligence/run/youtube-scraper`

Start a background scraper run. **Year is required.**

### Request body

```json
{
  "year": 2020,
  "dryRun": false,
  "limit": null,
  "missingOnly": true
}
```

| Field | Rules |
|-------|-------|
| `year` | **Required** int 1934–2100 |
| `dryRun` | Optional; default false (Run = apply PENDING) |
| `limit` | Optional null = all eligible for year |
| `missingOnly` | Default true |

### Responses

- **200/202** started:

```json
{
  "ok": true,
  "data": {
    "runId": "uuid",
    "status": "running",
    "year": 2020,
    "dryRun": false,
    "total": 40
  }
}
```

- **400** missing/invalid year
- **409** another scraper run already active

## GET `/intelligence/youtube-scraper/status`

### Response

```json
{
  "ok": true,
  "data": {
    "runId": "uuid-or-null",
    "status": "idle|running|completed|failed|stopped",
    "year": 2020,
    "dryRun": false,
    "index": 3,
    "total": 40,
    "currentMovie": { "id": "...", "titleEn": "Film", "year": 2020 },
    "phase": "searching",
    "recentOutcomes": [
      { "movie": "Earlier Film", "year": 2020, "outcome": "verified", "videoId": "…" }
    ],
    "counters": {
      "processed": 2,
      "verified": 1,
      "written": 1,
      "rejected": 4,
      "missing": 0,
      "blocked": 0,
      "failed": 0
    },
    "report": null,
    "error": null,
    "updatedAt": "2026-10-03T00:00:00.000Z"
  }
}
```

When `status` is `completed` | `failed` | `stopped`, `report` may include the final report object.

## POST `/intelligence/youtube-scraper/stop`

Request cooperative stop (after current film).

### Response

```json
{ "ok": true, "data": { "runId": "uuid", "stopRequested": true } }
```

- **404** if no active run

## UI contract (Intelligence Center)

| Control | Behavior |
|---------|----------|
| Year input | **Required** to enable Run/Preview |
| Optional limit | Cap batch; blank = all eligible for year |
| Preview checkbox | dry-run |
| Run / Preview button | Calls POST start; then polls status ~1.5s |
| Live panel | Shows current title, `index of total`, recent outcomes |
| Stop button | Visible while `running`; calls POST stop |
| Final summary | When completed/stopped/failed, show counters + report samples |

Single-flight: disable Start while status is `running`.
