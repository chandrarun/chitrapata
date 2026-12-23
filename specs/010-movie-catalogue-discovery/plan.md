# Implementation Plan: Movie Catalogue Discovery & Enrichment

**Branch**: `010-movie-catalogue-discovery` | **Date**: 2026-10-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/010-movie-catalogue-discovery/spec.md`

## Summary

Extend the **existing** C2A News Agent execution (`executeNewsAgentRun` → `runNewsAgent`) with a catalogue discovery/enrichment phase: extract up to **25** film candidates per run, match against the PostgreSQL movie catalogue (titles, aliases, year, company, external IDs, people), create unmatched films as **pending-review** records (not public until admin approval), enrich already-matched (especially public) films only with evidence-backed updates using existing Evidence / AIUpdate / Conflict / release-date authority patterns, skip name-only person creates, log catalogue outcomes on `NewsAgentRun`, and expose approve + filtered public listing via existing API/admin surfaces. **No second scheduler.** Monthly film intelligence stays enabled and must share uniqueness + evidence rules.

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js, ESM)

**Primary Dependencies**: `@chitrapata/intelligence` (newsRunner, entityResolution, confidence, changeDetection, releaseDateAuthority, sourceWeights), `@chitrapata/database` (Prisma Movie/Person/Evidence/AIUpdate), Express API (`apps/api`), existing admin + Intelligence Center UI patterns

**Storage**: PostgreSQL / Prisma (existing Movie, Person, MovieCast, MovieCrew, EntityAlias, Evidence, ChangeRecord, Conflict, AIUpdate, NewsAgentRun). Add backward-compatible publication gate on Movie + NewsAgentRun catalogue counters.

**Testing**: `tsx --test` in `packages/intelligence`; extend news/catalogue unit tests; API checks for public filter + admin approve where feasible

**Target Platform**: Backend agent + API; admin CMS/Intelligence Center for approval; public catalogue reads existing movie routes with new filter

**Project Type**: Monorepo web app — intelligence package + database migration + API (+ light admin UI)

**Performance Goals**: ≤25 catalogue candidates per News Agent run; share existing lock; do not block news ingest; first-time create is unique (SC-001)

**Constraints**: No fabricated facts; no separate scheduler; pending creates until admin approve; title+discriminator create gate; name-only credits skipped; do not overwrite official/manually verified with weaker evidence; monthly pipeline remains on

**Scale/Scope**: News-driven discoveries from existing news sources + entity extraction; reuse monthly Evidence→AIUpdate pipeline semantics; minimal schema (publication status + run counters); admin approve endpoint; public list/detail filter

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Constraint | Status | Notes |
|------------------------|--------|-------|
| I. Kannada-First | Pass | Catalogue is Kannada cinema; titles prefer/store Kn where evidenced |
| II. Data-Separated UI | Pass | API/service layer; no hard-coded catalogue in components |
| III. Differentiator First | Pass | Strengthens production lifecycle tracking via status/evidence without replacing gallery/people |
| IV. Mobile-First PWA | Pass | No new public layout required; filter only |
| V. Accessible craft | Pass | Admin approve can reuse existing admin patterns |
| Backend out of scope until requested | Justified | Spec explicitly requires agent + catalogue + API/admin |
| Mock/scrape constraints | Pass | Use configured public sources already used by news/monthly; no copyrighted scrape of images beyond existing placeholders/URLs from sources |

**Post-Phase 1 re-check**: Pass. Design reuses Evidence/AIUpdate; adds publication gate rather than inventing a parallel catalogue.

## Project Structure

### Documentation (this feature)

```text
specs/010-movie-catalogue-discovery/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── catalogue-discovery-api.md
└── tasks.md
```

### Source Code (repository root)

```text
packages/intelligence/src/
├── agent/newsRunner.ts              # after news ingest: catalogue phase (cap 25)
├── agent/newsScheduler.ts           # map new counters onto NewsAgentRun / status
├── agent/catalogueEnrichment.ts     # NEW: match/create/enrich orchestration
├── services/entityResolution.ts     # extend match inputs (aliases, year, …)
├── services/confidence.ts           # reuse
├── services/changeDetection.ts      # reuse
├── services/releaseDateAuthority.ts # reuse for release fields
└── **/*.test.ts

packages/database/prisma/
├── schema.prisma                    # Movie.publicationStatus (or equivalent); NewsAgentRun counters
└── migrations/…

apps/api/src/routes/
├── movies.ts                        # public list/detail: exclude PENDING_REVIEW
├── admin.ts                         # POST approve pending movie (or dedicated handler)
└── intelligence.ts / adminNewsAgent.ts  # status counters; optional AIUpdate create-movie approve

apps/web/src/pages/admin/
├── AdminMoviesPage.tsx              # filter/badge pending
└── IntelligenceCenterPage.tsx       # optional: show catalogue counters / pending creates
```

**Structure Decision**: Catalogue logic lives in intelligence (shared with news run), persistence via Prisma, publication gate on Movie, admin approve via existing admin auth. No new app package.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| New Movie publication field | Spec requires pending-review creates; `isDemo` already means seed vs curated and is not filtered publicly | Reusing `isDemo=true` for pending would conflate seed data and break admin edit semantics that set `isDemo: false` |
| Extract `catalogueEnrichment` module | Keeps newsRunner readable; reusable from tests | Inlining entire monthly runner into newsRunner would couple schedules and duplicate code poorly |
| Extend NewsAgentRun counters | Spec FR-015 / SC-007 need create/enrich/skip/conflict metrics on existing run log | Only logging to console fails operator status API consistency |
