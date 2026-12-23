# Contract: Full Movie Watch API & CLI

**Feature**: 004-youtube-full-movie  
**Date**: 2026-10-02

## Public — Movie detail

### `GET /api/movies/:slug`

**Response addition** (shape may nest under existing `data`):

```json
{
  "data": {
    "slug": "example-film",
    "videos": [
      {
        "id": "…",
        "titleEn": "Example Film — Full Movie",
        "url": "https://www.youtube.com/watch?v=VIDEO_ID",
        "type": "FULL_MOVIE",
        "thumbnailUrl": "https://img.youtube.com/vi/VIDEO_ID/hqdefault.jpg",
        "reviewStatus": "APPROVED"
      }
    ]
  }
}
```

**Rules**:

- Include `FULL_MOVIE` only when `reviewStatus === "APPROVED"`.
- Never return `PENDING` or `REJECTED` full-movie rows to anonymous clients.
- Trailers/teasers unchanged.

**Client contract**:

- If any approved `FULL_MOVIE` exists → show **Watch full movie**; embed that URL’s video id.
- Prefer first approved full-movie if multiples slip through (server should prevent multiples).

---

## Admin — Movie update

### `PATCH /api/admin/movies/:slug`

**Body additions** (all optional):

| Field | Type | Behavior |
|-------|------|----------|
| `fullMovieUrl` | string \| null \| `""` | Set/replace approved full-movie YouTube URL; empty/null clears approved full movie |
| `fullMovieTitleEn` | string | Optional title override |

**Effects**:

- Valid YouTube URL → upsert one `Video` with `type=FULL_MOVIE`, `reviewStatus=APPROVED`; demote/remove prior approved full movies for that movie.
- Invalid URL → `400` with clear message.
- Auth: existing admin session required.

### Optional candidate review (if exposed in v1)

### `POST /api/admin/movies/:slug/full-movie/:videoId/approve`

- Sets `reviewStatus=APPROVED`, `reviewedAt=now`; demotes other approved full movies.

### `POST /api/admin/movies/:slug/full-movie/:videoId/reject`

- Sets `reviewStatus=REJECTED`, `reviewedAt=now`.

### `GET /api/admin/movies/:slug`

- May include pending `FULL_MOVIE` videos for admin UI review.

---

## CLI — Discovery

### Command

```bash
pnpm --filter @chitrapata/database backfill:full-movies
pnpm --filter @chitrapata/database backfill:full-movies -- --dry-run
pnpm --filter @chitrapata/database backfill:full-movies -- --missing-only --limit=50
pnpm --filter @chitrapata/database backfill:full-movies -- --year=2024
```

### Behavior

| Flag | Meaning |
|------|---------|
| `--dry-run` | Search and log; no DB writes |
| `--missing-only` | Movies without an `APPROVED` `FULL_MOVIE` (default recommended) |
| `--limit=N` | Cap movies processed |
| `--year=YYYY` | Filter by movie year |

### Outputs

- Creates `Video` rows: `type=FULL_MOVIE`, `reviewStatus=PENDING`, provenance fields set.
- Does **not** auto-approve.
- Optional report: `docs/youtube-full-movie-backfill.json`.

### Env

- `YOUTUBE_API_KEY` or `GOOGLE_CSE_API_KEY` (+ `GOOGLE_CSE_CX` for CSE fallback).

---

## UI contracts (behavioral)

| Surface | Contract |
|---------|----------|
| Public movie detail | Separate controls: trailer vs Watch full movie |
| Watch full movie | Opens in-app embed; close stops playback |
| No approved link | Control absent |
| Admin movie edit | Field to paste/clear full-movie YouTube URL; save persists via PATCH |
