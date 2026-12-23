# Implementation Plan: Filmmaking Learning Hub MVP

**Branch**: `008-filmmaking-learning-hub` | **Date**: 2026-10-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-filmmaking-learning-hub/spec.md` (clarified: simple public UX, no difficulty / no learner performance tracking, quality-over-quantity curation, StudioBinder-as-reference only).

## Summary

Ship Chitrapata’s **Filmmaking Learning Hub**: a curated, admin-gated library of educational tutorials for **four departments only** (Script Writing, Direction, Cinematography, Music Composition).

**Public UX** must feel like a simple, inviting film-school landing—not a technical knowledge database: hero (“Learn the craft of cinema”), four large department cards with short craft copy + approved-resource counts, optional small Featured strip; department pages use search + simple curated ordering (Recommended / Latest), not Beginner/Intermediate/Advanced or a dense internal-topic wall. Modal playback on department pages plus shareable `/filmmaking/video/:slug`.

**Ops**: Admins run a **Filmmaking Intelligence Agent** that discovers English educational YouTube content via the **official YouTube Data API** (no browser scrape), classifies into departments/topics with evidence, and leaves items in **pending review**. Manual admin URL submit required. One agent run at a time. Quality over quantity (rough targets ~20–40 approved per Script/Direction/Cinematography, ~15–30 for Music). Trusted educators (e.g. StudioBinder) inform **what to teach / which channels to trust**—never copy their site or lesson text.

**Hard exclusions**: No difficulty/skill levels (Chitrapata does not track learner performance in this phase); no full LMS/progress. Separate from catalogue full-movie `Video` rows.

**Implementation note**: Core schema/API/agent/UI already landed under this branch. This plan refresh captures post-clarify UX and curation constraints so `/speckit-tasks` (or converge) can schedule remaining alignment work without reopening difficulty or LMS scope.

## Technical Context

**Language/Version**: TypeScript 5.8 (Node ESM for API / `@chitrapata/intelligence`; Vite React 19 for web)

**Primary Dependencies**: Express API, Prisma/PostgreSQL, React Router 7, TanStack Query, existing YouTube Data API v3 helpers (`YOUTUBE_API_KEY`, optional CSE), existing admin session auth (`requireAdmin`)

**Storage**: PostgreSQL via Prisma — **new** filmmaking models (departments, topics, sources, videos, join tables, evidence, agent runs). Do **not** overload catalogue `Video`. No difficulty column; no progress/LMS tables in MVP.

**Testing**: Quickstart manual + targeted unit tests for duplicate detection, public APPROVED-only filters, classification fixtures, URL allowlist; typecheck/lint/build after stages

**Target Platform**: Chitrapata monorepo — `apps/web` PWA + `apps/api` + `packages/database` + `packages/intelligence`

**Project Type**: Web application (monorepo) + in-process admin-triggered agent runner

**Performance Goals**: Department library first page &lt; 2s typical; paginated results; zero iframe players until modal/shareable page open; agent rate-limited to YouTube quota with pacing (~200–300ms between calls)

**Constraints**: APPROVED+available only on public surfaces; no mock production videos; **no difficulty / skill-level taxonomy** (no performance tracking); YouTube Data API only for discovery; allowlisted embeds (YouTube/Vimeo); one concurrent Filmmaking agent run; human approval gate; trusted source ≠ auto-approve; public hub stays simple (no deep taxonomy on landing); do not republish third-party curriculum text

**Scale/Scope**: 4 active departments; ~80+ seeded topics (**internal** classification / optional light public filter—not primary hub UI); trusted-source registry; **quality-capped** libraries (hundreds pending OK; public approved catalogues stay curated, not thousands); public hub + 4 department routes + video slug route; admin Filmmaking section (dashboard, agent, library, pending, departments, topics, sources, runs)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Kannada-First | Pass | Site brand/nav remain Chitrapata; Filmmaking hub copy English-first for MVP educational content; departments support optional `nameKn` / `descriptionKn` for later |
| II. Data-Separated UI | Pass | Departments/topics/videos from API; no hard-coded department name lists in presentational components |
| III. Differentiator First | Pass | Additive learning hub; does not replace gallery/people/calendar/production lifecycle |
| IV. Mobile-First PWA | Pass | Compact department controls, near-fullscreen modal, lazy thumbs, code-split routes |
| V. Accessible craft | Pass | Modal focus/ESC/restore; semantic cards; contrast within cinematic palette; simple composition over dense filter UI |
| Stack / workflow | Pass | Extends Express + Prisma + Vite; backend already in use |
| No copyrighted scrape | Pass | YouTube Data API + remote thumbnail URLs; no media mirroring; no browser scrape; StudioBinder etc. are reference only—not content to copy |
| Home section order | Pass w/ note | Spec requires Learn Filmmaking section; add as a new homepage block without removing differentiators (place after primary cinema rows) |

**Gate result**: PASS — proceed to Phase 0/1.

### Post-design re-check

Still PASS. Data model keeps LMS path hook optional (no progress tables in MVP). Contracts enforce APPROVED-only public reads, no difficulty fields, and admin-gated mutations. Public list cards omit quality/AI scores. Single-run agent avoids introducing Redis/BullMQ (not in repo). Quality catalogue targets are operational guidance for discovery/review, not a hard DB constraint.

## Project Structure

### Documentation (this feature)

```text
specs/008-filmmaking-learning-hub/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── public-filmmaking-api.md
│   └── admin-filmmaking-api.md
└── tasks.md                 # created by /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
packages/database/
├── prisma/schema.prisma                 # Filmmaking* models + enums (no difficulty)
├── prisma/migrations/..._filmmaking...
├── prisma/seed-filmmaking.ts            # 4 depts, topics, trusted sources, priorities
└── src/youtube/filmmaking.ts            # search + metadata helpers (API-only)

packages/intelligence/
└── src/agent/filmmakingRunner.ts        # discovery → filter → classify → evidence → PENDING
                                         # single-flight lock; availability recheck
                                         # no difficulty assignment; quality-first query pacing

apps/api/src/
├── routes/filmmaking.ts                 # public GET departments/videos (+ optional approvedCount)
├── routes/adminFilmmaking.ts            # admin CRUD + agent + review + manual submit
├── lib/filmmakingUrl.ts                 # allowlist parse YouTube/Vimeo → platform + id
└── main.ts                              # mount /api/filmmaking, /api/admin/filmmaking

apps/web/src/
├── lib/navigation.ts                    # Filmmaking nav item
├── api/hooks.ts (or filmmaking hooks)   # TanStack Query public hooks
├── pages/filmmaking/
│   ├── FilmmakingHubPage.tsx            # simple hero + 4 cards (+ optional Featured)
│   ├── FilmmakingDepartmentPage.tsx     # search + Recommended/Latest; minimal filters
│   └── FilmmakingVideoPage.tsx          # shareable /filmmaking/video/:slug
├── components/filmmaking/
│   ├── DepartmentCard.tsx               # name, craft blurb, count — no topic dump
│   ├── VideoLibraryCard.tsx             # no difficulty / no quality score on card
│   └── FilmmakingVideoModal.tsx         # lazy iframe; a11y close
├── pages/HomePage.tsx                   # Learn Filmmaking section
├── components/search/...                # Filmmaking category
└── pages/admin/filmmaking/              # Dashboard, Agent, Library, Pending, etc.
```

**Structure Decision**: New filmmaking domain alongside existing cinema catalogue — reuse YouTube API helpers, admin auth, modal embed pattern from `MovieDetailPage`, Intelligence single-run UX patterns. Do **not** merge into catalogue `Video`. Ignore any incomplete `dist/` filmmaking stubs; implement cleanly in `src/`.

**UX alignment residual** (post-clarify): tighten hub to one composition (hero + four cards; Featured optional, not a full library); prefer Recommended/Latest over exposing every seeded topic as a primary chip wall; ensure department cards surface approved counts; keep agent discovery preferred toward quality caps rather than maximizing row count.

## Complexity Tracking

> No constitution violations requiring justification beyond the noted homepage section addition (spec-mandated, non-displacing).
