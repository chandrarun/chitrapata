# Research: Movie Catalogue Discovery & Enrichment

**Feature**: `010-movie-catalogue-discovery`  
**Date**: 2026-10-09

## 1. Integration locus: News Agent vs new scheduler

**Decision**: Run catalogue discovery/enrichment as a **phase inside** `executeNewsAgentRun` / `runNewsAgent` (same lock, schedule, `NewsAgentRun`). Cap at **25** candidates per run.

**Rationale**: Spec FR-001 and clarifications forbid a second scheduler; 009 already owns the 10-minute cadence.

**Alternatives considered**: Separate cron — rejected. Only enrich from linked `NewsArticle.movieId` without discovery — rejected (would miss creates).

## 2. Publication gate for agent-created movies

**Decision**: Add `Movie.publicationStatus` enum: `PUBLIC` | `PENDING_REVIEW` | `REJECTED` (default `PUBLIC` for existing rows via migration backfill). Agent creates set `PENDING_REVIEW`. Public `GET /api/movies*` filters to `PUBLIC` (and existing industry rules). Admin approve → `PUBLIC`; reject → `REJECTED` (or soft-hide).

**Rationale**: Clarification requires create-now / public-later. `isDemo` already means seed vs non-seed and is not used as a public filter; admin edits force `isDemo: false`.

**Alternatives considered**:
- `isDemo=true` as pending — rejected (semantic collision with seed data).
- AIUpdate-only staging without Movie row — rejected (harder uniqueness / idempotent create-once).

## 3. Matching & uniqueness

**Decision**: Extend matching beyond current `matchMovieEntity` title/TMDB/IMDB to include `EntityAlias`, optional year, production company when present, and associated people when reliably identified. Stable identity: prefer external IDs; else slug derived from normalized title (+ year when available) with DB unique `slug` and careful upsert. Title-only (no year/company/key person/external ID) → **skip create**, log.

**Rationale**: Spec FR-003/005/013 clarifications; current news path ignores aliases.

**Alternatives considered**: Always create from title — rejected (clarification). FilmCandidate-only staging without Movie — weaker for catalogue API.

## 4. Enrichment & evidence pipeline

**Decision**: Reuse monthly patterns from `runner.ts`: `detectChanges` → `detectConflicts` → `decideReleaseDateUpdate` → `Evidence` + `ChangeRecord` + `AIUpdate` when not auto-approvable; auto-apply only `SAFE_AUTO_APPROVE_FIELDS` at high confidence on **already PUBLIC** movies. Never overwrite stronger/official/manually verified with weaker `NEWS_PUBLICATION` evidence (sourceWeights + HIGH_IMPACT_FIELDS). Equal-tier conflicts → OPEN Conflict / CONFLICTED AIUpdate / disputed marker — do not pick arbitrarily.

**Rationale**: Spec FR-004/008/009/010; monthly stack already proven.

**Alternatives considered**: Direct Movie.update without Evidence — rejected (no traceability).

## 5. People linking

**Decision**: Use `matchPersonName` with existing confidence gates; require signals beyond bare name for **create**. Name-only → skip Person create/link, log skipped credit (raw name may sit in evidence text). Reliable match → link via `MovieCast` / `MovieCrew` when role known.

**Rationale**: Clarification; admin `resolvePersonId` auto-creates on CMS edit — agents must be stricter.

**Alternatives considered**: Always create unverified Person — rejected.

## 6. Coexistence with monthly intelligence

**Decision**: Keep monthly discovery **enabled**. Both paths must use the same uniqueness (match before create) and evidence-priority helpers. Prefer extracting shared “applyDiscoveryToCatalogue” used by news phase and, over time, monthly — for this feature, news path must call the same match/evidence rules even if monthly isn’t fully refactored yet.

**Rationale**: Clarification Option B.

**Alternatives considered**: Disable monthly — rejected. Split TMDB-only monthly vs news-only — deferred as optional later (Option C).

## 7. Run logging & status

**Decision**: Extend `NewsAgentStats` + `NewsAgentRun` with catalogue counters: e.g. `moviesDiscovered`, `moviesCreated`, `moviesEnriched`, `fieldsChanged`, `moviesSkipped`, `peopleLinked`, `peopleSkipped`, `conflictsDetected`, `updatesProposed` (names may align with AgentRun vocabulary). Surface in `getNewsAgentStatus` summary/history.

**Rationale**: FR-015 / SC-007; unused `newEvents`/`newConfirmations` are not a substitute.

**Alternatives considered**: Only console logs — rejected.

## 8. Admin / public surfaces

**Decision**: Minimal admin `POST /api/admin/movies/:id/approve` (and reject) with `requireAdmin`. Admin movie list shows pending filter/badge. Public movies routes exclude `PENDING_REVIEW`/`REJECTED`. Optionally list pending creates in Intelligence Center; full new UI out of scope.

**Rationale**: Clarification + FR-016/019.

**Alternatives considered**: Filmmaking-style full pending page — deferred (YAGNI for MVP).

## 9. Events vs new movies

**Decision**: Poster/trailer/song/casting/release-date signals about a **matched** film enrich Movie / Video / Evidence or unused `IntelligenceMovieEvent` — never create a second Movie. Prefer Evidence/AIUpdate on existing movie; optionally write `IntelligenceMovieEvent` when a light event log helps without schema bloat.

**Rationale**: FR-012 / SC-004.

## 10. Testing

**Decision**: Unit tests for create gate (title+discriminator), dedupe, conflict preservation, name-only person skip, 25-cap, pending default, public filter behavior (API or pure filter helper). Failed-run recovery: second execute does not duplicate slug/identity.

**Rationale**: FR-018 / SC-001–010.
