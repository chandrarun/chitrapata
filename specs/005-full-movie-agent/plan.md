# Implementation Plan: Full Movie Link Agent

**Branch**: `005-full-movie-agent` | **Date**: 2026-10-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-full-movie-agent/spec.md`

## Summary

Deliver a **Full Movie Agent** (operator-runnable, News Agent–style) that searches YouTube for feature-length Kannada film matches and **updates** catalogue `Video` rows as `FULL_MOVIE` + `PENDING` candidates. Public Watch full movie stays gated behind existing admin approve/reject from `004-youtube-full-movie`. Agent supports dry-run, `--limit`, `--year`, missing-only default, and a JSON run report.

## Technical Context

**Language/Version**: TypeScript 5.8 (Node ESM)

**Primary Dependencies**: Prisma Client, existing YouTube search helpers (`packages/database/src/youtube/fullMovies.ts`), `@chitrapata/intelligence` agent runner pattern (`newsRunner`), dotenv CLI scripts

**Storage**: PostgreSQL via Prisma — reuse `Video` + `VideoType.FULL_MOVIE` + `VideoReviewStatus` (no new tables for v1)

**Testing**: Manual quickstart (dry-run → apply → admin approve → public watch); optional `tsx --test` for pure scoring helpers if extracted; no new test framework

**Target Platform**: Chitrapata monorepo operator tooling (`packages/intelligence` + `packages/database` YouTube module); admin/web already ship review + watch from 004

**Project Type**: CLI agent / intelligence pipeline (monorepo package), not a new UI surface

**Performance Goals**: Process small batches (`--limit=5..50`) within YouTube quota; pace ~250ms between searches; stop cleanly on quota exhaustion with report flag

**Constraints**: Never auto-approve; never overwrite approved links in missing-only mode; skip rejected same-URL; no HTML scrape of YouTube; human review via existing admin

**Scale/Scope**: Kannada catalogue films missing approved full-movie links; one best PENDING candidate write per film per hit URL; report file under `docs/`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Kannada-First | Pass | Agent targets Kannada cinema catalogue; public CTA labels unchanged from 004 |
| II. Data-Separated UI | Pass | Updates typed `Video` records; UI continues to consume API movie payload only |
| III. Differentiator First | Pass | Improves movie watch completeness; does not displace gallery/people/calendar |
| IV. Mobile-First PWA | Pass | No new public UI; relies on existing mobile-safe Watch modal from 004 |
| V. Accessible craft | Pass | No new front-end chrome; admin review path already present |
| Stack / workflow | Pass | Extends existing Express/Prisma/intelligence monorepo (backend already in use; constitution NestJS deferral superseded by shipped API) |
| No copyrighted scrape | Pass | YouTube Data API / CSE only + human approval; scoring penalizes shorts/trailers |

**Gate result**: PASS — proceed to Phase 0/1.

**Post-design re-check**: PASS — design reuses 004 schema/contracts; adds intelligence agent + CLI only; no unjustified new apps or scrape paths.

## Project Structure

### Documentation (this feature)

```text
specs/005-full-movie-agent/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── full-movie-agent-cli.md
└── tasks.md                 # created by /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
packages/database/src/youtube/
└── fullMovies.ts                 # reuse: search + score + youtubeId helpers (004)

packages/intelligence/
├── src/agent/fullMovieRunner.ts  # NEW: agent loop (select movies → search → update PENDING)
├── src/scripts/ingest-full-movies.ts  # NEW: CLI entry (dry-run, limit, year, missing-only)
├── package.json                  # script: ingest:full-movies
└── src/index.ts                  # export runFullMovieAgent if useful

packages/database/prisma/
└── backfill-full-movies.ts       # OPTIONAL: thin wrapper delegating to intelligence agent OR keep as compatibility alias

docs/
└── youtube-full-movie-agent.json # run report output path (agent writes)

apps/api + apps/web               # NO schema/UI rebuild required if 004 already shipped;
                                  # verify admin pending Approve/Reject + public filter still work
```

**Structure Decision**: Place the **agent orchestration** in `packages/intelligence` (same pattern as News Agent). Keep YouTube search/scoring in `packages/database` (already implemented in 004) and import/call it from the intelligence runner. Do not rebuild Watch UI or review enums. Optionally keep `backfill:full-movies` as a thin alias for operators who already learned that script name.

## Complexity Tracking

> No constitution violations requiring justification.
