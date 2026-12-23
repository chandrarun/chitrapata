# Implementation Plan: YouTube Full Movie Watch

**Branch**: `004-youtube-full-movie` | **Date**: 2026-10-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-youtube-full-movie/spec.md`

## Summary

Enable catalogue films to carry an **approved full-movie YouTube link**, discovered via an operator script (YouTube Data API search, parallel to trailer backfill) and curated in admin. Public movie detail shows **Watch full movie** only when approved, and plays the film in an **in-app YouTube embed** separate from trailer playback.

## Technical Context

**Language/Version**: TypeScript 5.8 (Node ESM for API/scripts; Vite React for web)

**Primary Dependencies**: Express API, Prisma, React 19, React Router, TanStack Query, YouTube Data API v3 (existing `YOUTUBE_API_KEY` / CSE fallback)

**Storage**: PostgreSQL via Prisma (`Video` extended with `FULL_MOVIE` type + review status)

**Testing**: Manual quickstart validation; optional script dry-run; no new test framework required for v1

**Target Platform**: Chitrapata monorepo — `apps/web` PWA + `apps/api` + `packages/database` CLI

**Project Type**: Web application (monorepo) + CLI discovery script

**Performance Goals**: Movie page Watch CTA &lt; 2 interactions; embed visible within ~5s on mid-range mobile; discovery script rate-limited to YouTube quota

**Constraints**: Manual approval before public publish; free embeddable YouTube only; no login scrape; trailers remain separate; mobile-first embed modal

**Scale/Scope**: One approved full-movie video per movie; discovery batchable with `--limit` / `--year` / `--missing-only` like trailer backfill

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Kannada-First | Pass | Public CTA may use English “Watch full movie” in v1 per spec assumptions; can add Kannada label later without schema change |
| II. Data-Separated UI | Pass | Full-movie URL lives on `Video` / API; UI consumes movie detail payload only |
| III. Differentiator First | Pass | Enhances movie detail watch experience; does not displace gallery/people/calendar |
| IV. Mobile-First PWA | Pass | Embed in responsive modal; close restores browsing; no permanent overlay |
| V. Accessible craft | Pass | Distinct CTA, keyboard-dismissible player, focus return, non-crashing unavailable embed |
| Stack / workflow | Pass | Extends existing Express + Prisma + Vite stack (backend already present; feature explicitly requests persist + script) |
| No copyrighted scrape | Pass | Only YouTube official search + human approval; reject piracy-like candidates in scoring/review |

**Gate result**: PASS — proceed to Phase 0/1.

## Project Structure

### Documentation (this feature)

```text
specs/004-youtube-full-movie/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── full-movie-api.md
└── tasks.md                 # created by /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
packages/database/
├── prisma/schema.prisma              # VideoType.FULL_MOVIE + Video review fields
├── prisma/backfill-full-movies.ts    # discovery CLI
├── src/youtube/fullMovies.ts         # search + score helpers
└── package.json                      # script: backfill:full-movies

apps/api/src/routes/
├── admin.ts                          # PATCH movie fullMovieUrl; approve/reject if needed
└── movies.ts                         # public detail includes approved FULL_MOVIE only

apps/web/src/
├── pages/MovieDetailPage.tsx         # Watch full movie CTA + embed modal
├── pages/admin/AdminMovieEditPage.tsx# full movie URL + approval affordance
└── components/movies/                # optional FullMoviePlayer modal extract
```

**Structure Decision**: Extend existing monorepo packages (database YouTube helpers + Prisma Video, API movie/admin routes, web movie detail + admin edit). Mirror `backfill-trailers.ts` / trailer embed UX rather than a new app.

## Complexity Tracking

> No constitution violations requiring justification.
