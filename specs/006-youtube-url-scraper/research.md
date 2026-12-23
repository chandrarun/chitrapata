# Research: YouTube URL Scraper with Movie Verification

**Feature**: 006-youtube-url-scraper  
**Date**: 2026-10-03  
**Updated**: Intelligence Center year kickstart + live progress clarifications

## R1 — Browser discovery (unchanged)

**Decision**: Playwright Chromium primary; headless default; `--headed` optional; query `{title} {year?} Kannada full movie`; SERP then top-K watch enrich; CAPTCHA → skip film continue.

**Rationale**: Prior clarify session; already implemented.

## R2 — Intelligence year scope

**Decision**: API + UI **require** `year` for kickstart. Pass `--year=YYYY` to Python. Default: all missing-only eligible films for that year; optional `limit` caps batch. Reject start if year missing/invalid.

**Rationale**: FR-012 / SC-007.

**Alternatives considered**: Optional year (rejected); hard-require limit without all-year default (rejected).

## R3 — Live progress transport

**Decision**:

1. Python writes `docs/youtube-url-scraper-progress.json` at start of each film and after each outcome (current title, index, total, status, recent outcomes ring buffer ~10).
2. Python also prints ASCII progress lines to stdout for the API parser (`PROGRESS|{json}`).
3. API exposes `GET /intelligence/youtube-scraper/status` reading that file + in-memory run handle.
4. Admin UI polls every ~1.5s while `status === 'running'`.

**Rationale**: Fits current `spawn` runner; no WebSocket infra; works on Windows; FR-013.

**Alternatives considered**: SSE stream from long POST (proxy timeouts); WebSocket (overkill); only final report (fails FR-013).

## R4 — Async kickstart vs blocking POST

**Decision**: Change Intelligence kickstart to **start-and-poll**:

- `POST /intelligence/run/youtube-scraper` → validate year → spawn Python in background → return `{ runId, status: 'running' }` immediately (202 or 200).
- Reject concurrent second start while a run is active (single-flight).
- Final report still written to `docs/youtube-url-scraper-report.json` on completion.

**Rationale**: Year batches exceed HTTP timeout; UI needs mid-run updates.

**Alternatives considered**: Keep blocking POST (fails live UX); queue worker (heavier).

## R5 — Cooperative Stop

**Decision**: `POST /intelligence/youtube-scraper/stop` creates `docs/youtube-url-scraper.stop`. Python checks the file **between films** (after current film completes). On stop: exit 0 with report `stopped: true`; keep PENDING already written. Delete stop file at next start.

**Rationale**: FR-016 — stop after current film; no rollback.

**Alternatives considered**: Kill process immediately (risk mid-write); rollback PENDING (rejected).

## R6 — Run vs Preview

**Decision**: UI Preview checkbox → `--dry-run`. Run without preview → apply PENDING. Unchanged public approve gate.

**Rationale**: FR-015.

## R7 — Progress UX fields

**Decision**: Status payload includes: `status` (idle|running|completed|failed|stopped), `year`, `dryRun`, `currentMovie` `{ id, titleEn, year }`, `index`, `total`, `recentOutcomes[]` (`verified|skipped|blocked|rejected|failed` + title + reason), counters.

**Rationale**: FR-013 Option C clarification.

## R8 — Verification / skip no full-movie

**Decision**: Keep verify scorer (title overlap + duration); no match → skip / no-write (FR-014).

## R9 — Constitution / legal

**Decision**: Unchanged — metadata discovery + PENDING review only.
