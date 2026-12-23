# Contract: Admin Filmmaking API

**Base path**: `/api/admin/filmmaking`  
**Auth**: `requireAdmin` (Bearer / admin session) on all routes  
**Rule**: Mutations denied for non-admin. No difficulty fields. Scores/evidence visible to admins only.

## Dashboard

### GET `/api/admin/filmmaking/dashboard`

```json
{
  "data": {
    "discovered": 500,
    "educational": 320,
    "approved": 210,
    "pendingReview": 70,
    "rejected": 40,
    "duplicates": 180,
    "unavailable": 8,
    "trustedSources": 25,
    "byDepartment": [
      { "code": "SCRIPT_WRITING", "nameEn": "Script Writing", "approved": 55 }
    ]
  }
}
```

`byDepartment.approved` helps operators compare against soft quality targets (~20–40 Script/Direction/Cinematography; ~15–30 Music)—informational only, not enforced by API.

## Agent

### GET `/api/admin/filmmaking/agent/status`

```json
{
  "data": {
    "running": false,
    "activeRunId": null,
    "lastRun": { /* FilmmakingAgentRun summary or null */ }
  }
}
```

### POST `/api/admin/filmmaking/agent/run`

Body:
```json
{
  "action": "discovery" | "classification" | "availability" | "revalidate",
  "language": "ENGLISH",
  "departmentCodes": ["SCRIPT_WRITING", "DIRECTION", "CINEMATOGRAPHY", "MUSIC_COMPOSITION"],
  "trustedSourcesOnly": true,
  "publishedAfter": "2026-01-01"
}
```

**Behavior**: Discovery MUST prefer trusted sources and quality over maximizing inventry; MUST NOT assign difficulty. Classification output may include quality/relevance scores for **admin review**, never learner levels.

**Response** `202` / `200`: `{ data: { runId, status: "RUNNING" } }`  
**Response** `409`: another Filmmaking agent run is already active  
**Response** `401/403`: not admin

### POST `/api/admin/filmmaking/agent/stop` (optional MVP)

Best-effort cooperative stop of the active run (if implemented like scraper stop).

### GET `/api/admin/filmmaking/agent/runs`

Paginated agent run history.

## Manual submit

### POST `/api/admin/filmmaking/videos/submit`

Body: `{ "url": "https://www.youtube.com/watch?v=...", "departmentCodes"?: string[], "topicSlugs"?: string[] }`

**Behavior**: Parse allowlisted platform; fetch YouTube metadata when applicable; create `PENDING_REVIEW`; attach optional department/topic hints.  
**Response** `201`: video summary  
**Response** `400`: invalid / non-allowlisted URL  
**Response** `409`: duplicate platform + externalVideoId

## Review & library

### GET `/api/admin/filmmaking/videos`

Query: `status`, `department`, `search`, `page`, `limit` (all statuses for admin).

### GET `/api/admin/filmmaking/videos/:id`

Full admin detail including evidence, scores, reason, source — still **no** difficulty field.

### PATCH `/api/admin/filmmaking/videos/:id`

Edit metadata, departments, topics, contentType, language, descriptions (not arbitrary embed hosts; not difficulty).

### POST `/api/admin/filmmaking/videos/:id/approve`  
### POST `/api/admin/filmmaking/videos/:id/reject`  
### POST `/api/admin/filmmaking/videos/:id/archive`  
### POST `/api/admin/filmmaking/videos/:id/recheck`

Status transitions per data-model.md.

## Departments / topics / sources

### GET|POST|PATCH `/api/admin/filmmaking/departments`  
### GET|POST|PATCH `/api/admin/filmmaking/topics` (scoped by departmentId)  
### GET|POST|PATCH `/api/admin/filmmaking/sources`  
### GET|PATCH `/api/admin/filmmaking/source-priorities`

Admin may deactivate entities; public lists respect `isActive` / `active`.  
Topics remain fully editable here even when public UI de-emphasizes them.
