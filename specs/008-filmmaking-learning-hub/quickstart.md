# Quickstart: Filmmaking Learning Hub MVP

**Feature**: `008-filmmaking-learning-hub`  
**Purpose**: Validate the hub end-to-end after implementation (not a full test suite).

## Prerequisites

- Postgres running; `packages/database` migrated and seeded (filmmaking seed included)
- `apps/api` and `apps/web` running (`pnpm` / `npm run dev` from repo root)
- **`YOUTUBE_API_KEY`** in repo-root `.env` (same key used for trailer / full-movie backfill). Enable YouTube Data API v3 on the Google Cloud project. Optional: `GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX` are not required for filmmaking discovery (API-only).
- Admin credentials available (existing Chitrapata admin login)

## 1. Schema & seed

```bash
# from repo root
pnpm --filter @chitrapata/database migrate:deploy
# or: pnpm --filter @chitrapata/database exec prisma migrate deploy
pnpm --filter @chitrapata/database seed:filmmaking
```

**Expect**: Exactly four active departments (`script-writing`, `direction`, `cinematography`, `music-composition`); topic counts match brief; trusted sources and priority rows present; **no** difficulty enum/column; **no** progress/LMS tables.

## 2. Public hub (simple & empty-safe)

1. Open `/filmmaking` — hero (“Learn the craft of cinema” or equivalent) + **exactly four** department cards from API (not hard-coded names). Cards show short craft description and approved-resource **count** when available.
2. Confirm landing does **not** show deep topic taxonomies, difficulty filters, or a full tutorial dump. Optional Featured strip of ~4–8 approved items is OK.
3. Open each `/filmmaking/{slug}` — empty library OK; search + simple sort (Recommended / Latest); **no** Beginner/Intermediate/Advanced; topic chips if present must not dominate as the primary UI.
4. Confirm main nav includes Filmmaking; homepage shows Learn Filmmaking section without fake video cards when empty.

## 3. Manual admin submit → approve → watch

1. Login as admin → Admin → Filmmaking.
2. Submit a known educational YouTube URL (allowlisted).
3. **Expect**: Pending review item with metadata; not visible on public department page yet.
4. Approve the item.
5. Public department page shows card (thumb, title, channel, department, language — **no** difficulty, **no** quality score on the card).
6. Click card → modal loads player **only now**; ESC/close/outside stop playback.
7. Open `/filmmaking/video/{slug}` — same player experience + SEO title.
8. Watch original opens provider site.

## 4. Duplicate & security

1. Re-submit same URL → 409 / duplicate, single library row.
2. Submit non-allowlisted iframe host → 400, no row.
3. Logged-out POST agent/run or approve → 401/403.

## 5. Agent discovery (optional if quota available)

1. Agent status shows not running.
2. Start discovery for one department, English, trusted-sources preferred.
3. **Expect**: Run record; second start while running → **409** already running.
4. When complete: pending candidates with evidence/department/topic proposals; **no** difficulty assignment; none public until approve.
5. Reject one; approve one; public list matches.
6. Prefer stopping discovery when quality is enough over inventing thousands of low-value rows (soft target awareness via dashboard `byDepartment.approved`).

## 6. Availability

1. Force or run availability on an approved video that is deleted/private on YouTube (or simulate).
2. **Expect**: status `UNAVAILABLE`; hidden from public; still in admin.

## 7. Search & regressions

1. Search an approved tutorial title → Filmmaking category hit linking to video slug.
2. Smoke: `/movies/:slug` trailer/full-movie, news, people still work.

## Contracts reference

- [public-filmmaking-api.md](./contracts/public-filmmaking-api.md)
- [admin-filmmaking-api.md](./contracts/admin-filmmaking-api.md)
- [data-model.md](./data-model.md)

## Done when

All SC-001–SC-012 smoke behaviors in [spec.md](./spec.md) pass for a local environment with at least one real approved tutorial, and public UX matches the simple curated hub (no difficulty, no performance tracking, no deep taxonomy on landing).
