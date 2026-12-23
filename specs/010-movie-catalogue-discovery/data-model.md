# Data Model: Movie Catalogue Discovery & Enrichment

**Feature**: `010-movie-catalogue-discovery`  
**Store**: PostgreSQL (Prisma)  
**Date**: 2026-10-09

## Existing entities (reuse)

### Movie

Canonical catalogue film. Key fields already present: `slug` (unique), `titleEn`/`titleKn`, `tmdbId`/`imdbId`, `year`, `status` (`MovieStatus`), `releaseDate` / `verifiedReleaseDate`, `verificationStatus`, `isDemo`, synopsis, media URLs, theatrical/OTT fields, etc.

### Person / MovieCast / MovieCrew / EntityAlias

Person identity + cast/crew links + alias table for alternate titles/names.

### Evidence / ChangeRecord / Conflict / AIUpdate

Field-level provenance, change audit, multi-source conflict, editorial queue — reuse for enrichments and disputed fields.

### NewsAgentRun

Existing news-agent execution record — extend with catalogue counters (below).

### Source

Publication/source metadata used for evidence `sourceId` and priority/reliability.

## New / changed fields

### Movie.publicationStatus (new)

| Value | Meaning |
|-------|---------|
| `PUBLIC` | Visible on public catalogue API/UI |
| `PENDING_REVIEW` | Agent-created (or held); admin must approve |
| `REJECTED` | Admin rejected; not public |

**Rules**:
- Migration: existing rows → `PUBLIC` (preserve current visibility).
- Agent **create** → `PENDING_REVIEW` (clarification).
- Admin approve → `PUBLIC`; reject → `REJECTED`.
- Enrichment of `PUBLIC` movies does **not** force whole movie back to pending.
- Public list/detail queries MUST filter `publicationStatus = PUBLIC` (in addition to existing industry filters).

Optional companion: `publicationReviewedAt`, `publicationReviewedByAdminId` if low-cost; otherwise approval can be logged via ChangeRecord/AIUpdate.

### NewsAgentRun catalogue counters (new Int defaults 0)

Suggested columns (names may be adjusted to Prisma conventions):

| Field | Meaning |
|-------|---------|
| `moviesDiscovered` | Candidates considered this run |
| `moviesCreated` | New Movie rows created |
| `moviesEnriched` | Existing movies updated or proposed |
| `fieldsChanged` | Applied field updates count |
| `moviesSkipped` | Skipped creates/updates (title-only, lock policy, etc.) |
| `peopleLinked` | Cast/crew links made |
| `peopleSkipped` | Name-only credits skipped |
| `conflictsDetected` | Conflicts opened/flagged |
| `updatesProposed` | AIUpdates queued |

Map from extended `NewsAgentStats` in `newsScheduler.mapStatsToRunCounters`.

## Logical entities (runtime)

### DiscoveryCandidate

In-memory / ephemeral structure before persist:

- normalized title(s), optional year, company, people, external IDs
- source ref, publishedAt
- discriminatorPresent: boolean (create gate)
- matchedMovieId?: string

### FieldEvidence (persisted as Evidence)

- entityType=`Movie` (or Person), entityId, fieldName
- proposed/old values, sourceId, confidence, verificationStatus, evidenceHash, retrievedAt

## State transitions

### Movie publication

```text
[agent create] → PENDING_REVIEW
    ├─ admin approve → PUBLIC
    └─ admin reject  → REJECTED

PUBLIC + enrichment → stays PUBLIC (field-level AIUpdate/Conflict as needed)
```

### Match / create decision

```text
discovery
  ├─ no discriminator → SKIP (log)
  ├─ match existing   → ENRICH (evidence rules)
  └─ no match         → CREATE PENDING_REVIEW (unique slug/identity)
```

### Person credit

```text
credit
  ├─ reliable match → LINK MovieCast/Crew
  ├─ strong new identity → CREATE Person + LINK
  └─ name-only → SKIP (log peopleSkipped)
```

## Validation rules

- Uniqueness: no second Movie for same stable identity (slug / external ID / high-confidence match).
- Create gate: title + ≥1 of {year, production company, key person, external ID}.
- Cap: ≤25 DiscoveryCandidates processed for catalogue phase per NewsAgentRun.
- Never invent field values without evidence.
- Weaker source MUST NOT replace official/manually verified / higher-priority field values.

## Relationships

- News articles may still set `NewsArticle.movieId` when matched (existing behavior).
- Catalogue phase may create Movie first (pending), then later news links can attach.
- Monthly `AgentRun` / `FilmCandidate` remain; shared match rules prevent duplicate PUBLIC/PENDING pairs for the same identity (match includes PENDING_REVIEW movies).
