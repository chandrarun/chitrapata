# Contract: Catalogue Discovery (API surfaces)

**Feature**: `010-movie-catalogue-discovery`  
**Auth**: Public reads filtered; admin mutations require `requireAdmin`

## Public catalogue

### `GET /api/movies` and `GET /api/movies/:slug` (existing)

**Change**: Results MUST exclude movies with `publicationStatus` in (`PENDING_REVIEW`, `REJECTED`) unless an explicit admin-only query is used on a different route.

| Caller | Sees PENDING_REVIEW? |
|--------|----------------------|
| Public | No |
| Admin movie CMS | Yes (with badge/filter) |

No change to URL shape required.

## Admin approval

### `POST /api/admin/movies/:idOrSlug/publication`

Approve or reject an agent-created (or pending) movie.

**Auth**: Admin

**Body**:

```json
{
  "action": "approve" | "reject"
}
```

**Response `200`**:

```json
{
  "data": {
    "id": "…",
    "slug": "…",
    "publicationStatus": "PUBLIC"
  }
}
```

| Status | When |
|--------|------|
| `400` | Invalid action / not pending |
| `401`/`403` | Unauthenticated / not admin |
| `404` | Movie not found |

### `POST /api/admin/movies/publication/approve-all`

Approve every movie currently in `PENDING_REVIEW` (sets each to `PUBLIC`, emits `NEW_MOVIE` per title).

**Auth**: Admin

**Body**: `{}` (empty)

**Response `200`**:

```json
{
  "data": {
    "approved": 3,
    "movies": [
      { "id": "…", "slug": "…", "publicationStatus": "PUBLIC" }
    ]
  }
}
```

### `POST /api/intelligence/updates/approve-all`

Approve every `PENDING` AIUpdate (same field-apply rules as single approve). Conflicted rows are not included.

**Auth**: Admin (intelligence router auth)

**Response `200`**:

```json
{
  "data": {
    "approved": 5,
    "updates": [ /* approved AIUpdate rows */ ]
  }
}
```

## News Agent status (extend existing)

### `GET /api/admin/news-agent/status` (existing)

**Change**: `summary` / recent run rows MAY include catalogue counters when present:

```json
{
  "moviesDiscovered": 12,
  "moviesCreated": 1,
  "moviesEnriched": 3,
  "fieldsChanged": 5,
  "moviesSkipped": 2,
  "peopleLinked": 1,
  "peopleSkipped": 4,
  "conflictsDetected": 0,
  "updatesProposed": 2
}
```

Exact field names MUST match persisted `NewsAgentRun` columns.

## Manual news run (existing)

`POST /api/intelligence/run/news` and `POST /api/news/ingest` continue to trigger the full News Agent (news + catalogue phase). No new catalogue-only scheduler endpoint.

## Out of contract

- New public “pending movies” browse page
- Separate catalogue agent scheduler
- Replacing monthly intelligence approve APIs (they remain; may later share helpers)
