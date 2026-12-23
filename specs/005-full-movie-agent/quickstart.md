# Quickstart: Full Movie Link Agent

**Feature**: 005-full-movie-agent  
**Date**: 2026-10-02

Validate agent pull → PENDING update → admin approve → public watch. See [data-model.md](./data-model.md) and [contracts/full-movie-agent-cli.md](./contracts/full-movie-agent-cli.md). Depends on watch/admin paths from `004-youtube-full-movie`.

## Prerequisites

- Postgres up; `.env` has `DATABASE_URL`
- `YOUTUBE_API_KEY` **or** `GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX`
- Schema includes `VideoType.FULL_MOVIE` + `VideoReviewStatus` (004 migration applied)
- API + web running for approve/watch checks (`pnpm dev:api`, `pnpm dev:web`)
- Admin credentials available

## 1. Dry-run (no writes)

```bash
pnpm --filter @chitrapata/intelligence ingest:full-movies -- --dry-run --limit=5
```

**Expect**:

- Progress lines for up to 5 eligible films
- Report at `docs/youtube-full-movie-agent.json` with `dryRun: true`, `written: 0`
- No new PENDING `FULL_MOVIE` rows in DB

## 2. Apply small batch

```bash
pnpm --filter @chitrapata/intelligence ingest:full-movies -- --missing-only --limit=5
```

**Expect**:

- `written` ≥ 0 in report (may be 0 if no YouTube hits)
- New rows (if any) have `type=FULL_MOVIE`, `reviewStatus=PENDING`
- Public `/movies/{slug}` still **hides** Watch full movie for those films

## 3. Operator review (Story 2)

1. Admin → edit a movie that received a PENDING candidate.
2. Approve → public page shows **Watch full movie**.
3. On another candidate, Reject → public stays hidden; re-run agent does not recreate that URL as PENDING.

## 4. Safety checks

| Case | Expect |
|------|--------|
| Film already APPROVED full movie | Skipped in missing-only |
| `--dry-run` then inspect DB | No new Video rows |
| Quota exhausted mid-run | Stops; `stoppedForQuota: true`; no corrupt APPROVED state |
| Trailer-only YouTube results | Film counted missing / no PENDING write |

## 5. Optional year filter

```bash
pnpm --filter @chitrapata/intelligence ingest:full-movies -- --year=2018 --limit=10 --dry-run
```

## 6. Done when

- [ ] Dry-run produces report without writes
- [ ] Apply creates PENDING only
- [ ] Approve path unlocks public Watch full movie
- [ ] Reject + re-run does not spam the same URL
- [ ] Missing-only leaves existing APPROVED links untouched
