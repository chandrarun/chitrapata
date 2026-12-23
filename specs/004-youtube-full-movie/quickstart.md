# Quickstart: YouTube Full Movie Watch

**Feature**: 004-youtube-full-movie  
**Date**: 2026-10-02

Validate end-to-end after implementation. See [data-model.md](./data-model.md) and [contracts/full-movie-api.md](./contracts/full-movie-api.md).

## Prerequisites

- Postgres running; `.env` has `DATABASE_URL`, `YOUTUBE_API_KEY` (or `GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX` for CSE fallback)
- API: `pnpm dev:api` (or `npm run dev:api`)
- Web: `pnpm dev:web`
- Admin credentials available (existing admin login)

## 1. Schema

```bash
pnpm --filter @chitrapata/database generate
# migration: packages/database/prisma/migrations/20261002120000_video_full_movie
pnpm --filter @chitrapata/database exec prisma migrate deploy
```

**Expect**: Prisma client includes `VideoType.FULL_MOVIE` and `VideoReviewStatus`.

## 2. Manual admin path (Story 3 + Story 1)

1. Log in as admin → open a movie in admin edit.
2. Paste a known legitimate full-movie YouTube URL in **Full movie** → Save.
3. Open public `/movies/{slug}`.
4. Confirm **Watch full movie** appears (trailer control still separate).
5. Open player → film embeds in-app → close → audio stops.
6. Clear full-movie URL in admin → Save → public page no longer shows Watch full movie.

## 3. Discovery path (Story 2)

```bash
pnpm --filter @chitrapata/database backfill:full-movies -- --dry-run --limit=5
pnpm --filter @chitrapata/database backfill:full-movies -- --missing-only --limit=5
```

**Expect**:

- Dry-run logs search hits without writing.
- Apply creates `PENDING` `FULL_MOVIE` videos only.
- Report written to `docs/youtube-full-movie-backfill.json`.
- Public movie page still **hides** Watch full movie until approve.

Approve via admin (URL field or Approve on pending candidates) → public Watch full movie appears.

## 4. Negative checks

| Case | Expect |
|------|--------|
| Movie with trailer only | No Watch full movie |
| Pending candidate only | No Watch full movie |
| Rejected candidate | No Watch full movie |
| Invalid YouTube URL in admin | Save error; no change |
| Mobile viewport | Embed usable; close restores page |

## 5. Done when

- [ ] Manual approve path works on desktop and phone-width
- [ ] Discovery creates pending only
- [ ] Public never shows pending/rejected
- [ ] Trailer and full movie remain distinct
