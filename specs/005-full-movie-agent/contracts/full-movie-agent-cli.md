# Contract: Full Movie Agent CLI

**Feature**: 005-full-movie-agent  
**Date**: 2026-10-02

## Command

```bash
pnpm --filter @chitrapata/intelligence ingest:full-movies -- [flags]
```

### Flags

| Flag | Default | Behavior |
|------|---------|----------|
| `--dry-run` | off | Search and report; **no** Video writes |
| `--missing-only` | on (unless `--refresh`) | Only films without APPROVED or PENDING `FULL_MOVIE` |
| `--refresh` | off | Allow re-search when PENDING exists; still never auto-approve; still skip REJECTED same URL |
| `--limit=N` | unlimited | Max movies to process |
| `--year=YYYY` | none | Filter catalogue by release year |

### Auth / env

| Variable | Required |
|----------|----------|
| `DATABASE_URL` | Yes |
| `YOUTUBE_API_KEY` **or** (`GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX`) | Yes for search |

Exit `1` if search credentials missing or fatal DB error.

### Stdout

Human-readable progress lines per film:

- `✓ [youtube_api|google_cse] {title} — {videoId} score=…`
- `· no hit — {title}`
- `skip rejected URL` / skip existing
- Quota warning then stop

Summary block with counters.

### Report file

**Path**: `docs/youtube-full-movie-agent.json`

```json
{
  "at": "2026-10-02T12:00:00.000Z",
  "source": "full_movie_agent",
  "dryRun": true,
  "missingOnly": true,
  "year": null,
  "processed": 5,
  "found": 3,
  "missing": 2,
  "failed": 0,
  "written": 0,
  "skippedRejected": 0,
  "skippedExisting": 0,
  "stoppedForQuota": false,
  "sampleHits": [],
  "sampleMissing": []
}
```

---

## Compatibility alias (optional)

```bash
pnpm --filter @chitrapata/database backfill:full-movies -- [same flags]
```

MUST produce equivalent PENDING writes and SHOULD document that intelligence `ingest:full-movies` is canonical.

---

## Downstream contracts (reuse 004 — no change required)

| Interface | Rule |
|-----------|------|
| `GET /api/movies/:slug` | Never returns PENDING/REJECTED `FULL_MOVIE` |
| `GET /api/admin/movies/:slug` | Includes PENDING candidates for review |
| `POST .../full-movie/:videoId/approve` | Publishes; demotes other APPROVED |
| `POST .../full-movie/:videoId/reject` | Hides; agent must not recreate same URL as PENDING |

See `specs/004-youtube-full-movie/contracts/full-movie-api.md`.

---

## Programmatic API (optional export)

```ts
runFullMovieAgent(prisma, {
  dryRun?: boolean;
  missingOnly?: boolean;
  limit?: number;
  year?: number;
}): Promise<{ stats: FullMovieAgentStats; sample: … }>
```

Used by the CLI script; may be exported from `@chitrapata/intelligence` for future schedulers.
