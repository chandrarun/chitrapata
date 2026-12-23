# Research: YouTube Full Movie Watch

**Feature**: 004-youtube-full-movie  
**Date**: 2026-10-02

## R1 — Storage: extend Video vs new model

**Decision**: Extend existing `Video` with `VideoType.FULL_MOVIE` plus `reviewStatus` (`PENDING` | `APPROVED` | `REJECTED`) and light provenance fields (`channelTitle`, `durationSeconds`, `discoveredAt`).

**Rationale**: Trailers already use `Video`; admin and public movie payloads already include `videos[]`. A second link table would duplicate URL/thumbnail patterns.

**Alternatives considered**: Separate `MovieFullMovieLink` table (cleaner domain name, more migrations/joins); store URL only on `Movie` column (blocks candidates + provenance + history).

## R2 — Discovery transport

**Decision**: YouTube Data API v3 `search.list` (+ optional duration via `videos.list`), with Google CSE `site:youtube.com` fallback — same auth keys as trailer backfill (`YOUTUBE_API_KEY` / `GOOGLE_CSE_API_KEY`).

**Rationale**: Proven in `packages/database/src/youtube/trailers.ts` and `backfill-trailers.ts`; quota and env already documented.

**Alternatives considered**: Crawl4AI / HTML scrape of YouTube (fragile, ToS risk); TMDB videos endpoint (rarely has full films); manual-only (fails FR-005).

## R3 — Candidate vs published

**Decision**: Discovery writes `FULL_MOVIE` rows with `reviewStatus=PENDING`. Public API and UI expose only `APPROVED`. Admin paste sets `APPROVED` immediately. Reject sets `REJECTED` (hidden; discovery may skip if rejected URL already recorded).

**Rationale**: Spec FR-006 / FR-007 require human gate against piracy and false “full movie” clips.

**Alternatives considered**: Auto-approve high scores (unsafe); Evidence-only without Video row (weaker public playback path).

## R4 — Ranking heuristics

**Decision**: Score candidates by title match + year + “full movie” / Kannada / official channel signals; **penalize** trailer/teaser/song/review/shorts; prefer duration ≥ ~60 minutes when API returns duration; never auto-approve.

**Rationale**: Spec SC-003/SC-006 and edge cases on mislabeled shorts.

**Alternatives considered**: Channel allowlist only (too sparse for Sandalwood); duration-only (misses poorly tagged long uploads).

## R5 — Public playback UX

**Decision**: Reuse movie-detail modal pattern used for trailers: **Watch full movie** opens a dedicated modal with `youtube.com/embed/{id}`; closing clears iframe `src` / unmounts to stop audio. Keep trailer play control separate.

**Rationale**: Spec FR-001–FR-003, SC-001; consistent with existing trailer modal on `MovieDetailPage`.

**Alternatives considered**: Inline always-on player (heavy for mobile); external-only link (fails FR-002).

## R6 — One active approved full movie

**Decision**: On approve or admin save, demote/delete other `APPROVED` `FULL_MOVIE` rows for that movie (keep at most one approved). Pending candidates may coexist for review.

**Rationale**: FR-009.

**Alternatives considered**: Multiple approved mirrors (confusing UX).

## R7 — Admin surface

**Decision**: Add full-movie URL field on `AdminMovieEditPage` (parallel to trailer URL); optional list of pending candidates with Approve/Reject if present. Discovery remains CLI (`pnpm … backfill:full-movies`) for v1; admin Intelligence “run” button out of scope.

**Rationale**: Spec Story 3 + assumption that discovery is an operator script.

**Alternatives considered**: Full candidate inbox page (defer to later); auto-run on every deploy (quota burn).
