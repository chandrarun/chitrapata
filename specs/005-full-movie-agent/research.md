# Research: Full Movie Link Agent

**Feature**: 005-full-movie-agent  
**Date**: 2026-10-02

## R1 — Agent home: intelligence vs database CLI only

**Decision**: Implement a first-class **Full Movie Agent** in `packages/intelligence` (`fullMovieRunner.ts` + `ingest-full-movies.ts`), mirroring `newsRunner` / `ingest:news`. Reuse search/scoring from `packages/database/src/youtube/fullMovies.ts`.

**Rationale**: Spec asks for an **agent** that pulls and updates—not only a one-off backfill. Intelligence package already owns operator agent pipelines, stats objects, and CLI reporting. Database module remains the YouTube transport library.

**Alternatives considered**: Only polish `backfill-full-movies.ts` in database (meets FR mechanically but weak “agent” identity); duplicate search code inside intelligence (drift risk).

## R2 — Schema changes

**Decision**: **No new Prisma models** for v1. Continue writing `Video` rows with `type=FULL_MOVIE`, `reviewStatus=PENDING`, provenance fields from 004.

**Rationale**: Spec entities map 1:1 to existing Video review model; SC-002/FR-003 already enforced by public API filter. Avoids migration churn.

**Alternatives considered**: `AgentRun` table for history (nice for future admin UI; defer); `Movie.fullMovieUrl` column (loses candidates/history).

## R3 — Update semantics (“pull and update”)

**Decision**:

- Default **missing-only**: movies with no `APPROVED` or `PENDING` `FULL_MOVIE` (or no APPROVED — prefer skipping films that already have PENDING to avoid noise; align with 004 CLI: skip if APPROVED or PENDING exists).
- On hit: create PENDING Video if URL new; skip if same URL already PENDING/APPROVED/REJECTED.
- Never set APPROVED from the agent.
- Never demote/delete APPROVED rows in missing-only mode.

**Rationale**: Spec FR-002–FR-004, FR-010; matches 004 discovery safety.

**Alternatives considered**: Always refresh PENDING title/channel on re-run (optional later); auto-approve high scores (rejected by spec).

## R4 — Search transport

**Decision**: Call existing `searchYoutubeFullMovie` / `hasYoutubeSearch` / scoring (YouTube Data API v3 + CSE fallback). Pace requests; on `YOUTUBE_QUOTA`, stop and set report flag.

**Rationale**: Proven in 004; env keys already documented (`YOUTUBE_API_KEY`, `GOOGLE_CSE_*`).

**Alternatives considered**: New Crawl4AI scrape (ToS/fragile); LLM-only URL guessing (unreliable).

## R5 — CLI contract & report

**Decision**: Script flags: `--dry-run`, `--missing-only` (default unless `--refresh`), `--limit=N`, `--year=YYYY`. Write report to `docs/youtube-full-movie-agent.json` with counts: found, written, skippedRejected, skippedExisting, missing, failed, stoppedForQuota, sampleHits/sampleMissing.

**Rationale**: Spec Story 3 / FR-008 / FR-009. Distinct filename from 004’s `youtube-full-movie-backfill.json` so both CLIs can coexist during transition.

**Alternatives considered**: Only stdout (harder for operators); shared report path (confusing which tool wrote it).

## R6 — Compatibility with 004 backfill

**Decision**: Keep `pnpm --filter @chitrapata/database backfill:full-movies` working by either (a) leaving it as-is for a short period, or (b) turning it into a thin re-export that shells the intelligence agent. Prefer (b) once agent is stable so one code path owns writes.

**Rationale**: Operators may already use the 004 script name from quickstart; single write path reduces divergence.

**Alternatives considered**: Delete database backfill immediately (breaks muscle memory); maintain two divergent loops (bad).

## R7 — Admin / public UI

**Decision**: Out of scope for new screens. Verify 004 paths still satisfy Story 2 (pending list + Approve/Reject + public Watch).

**Rationale**: Spec assumptions explicitly focus this feature on agent pull + update.

**Alternatives considered**: Admin “Run Full Movie Agent” button (defer; quota + long jobs better as CLI).

## R8 — Scheduling

**Decision**: v1 is **on-demand CLI only** (like `ingest:news`). Optional daily scheduler hook is out of scope unless added later beside existing intelligence schedulers.

**Rationale**: YouTube quota is scarce; unattended full-catalogue runs can burn daily search units.

**Alternatives considered**: Wire into API boot scheduler (quota risk); cron docs only (acceptable as operator note in quickstart, not code).
