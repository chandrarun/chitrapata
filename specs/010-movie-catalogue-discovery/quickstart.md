# Quickstart: Movie Catalogue Discovery & Enrichment

**Feature**: `010-movie-catalogue-discovery`  
**Goal**: Prove create-once pending movies, evidence-safe enrichment, person skip rules, run counters, and public filter.

## Prerequisites

- Feature 009 News Agent schedule running (same lock/scheduler)
- Migrations applied (including `Movie.publicationStatus` + `NewsAgentRun` catalogue counters)
- Admin credentials
- See [data-model.md](./data-model.md) and [contracts/catalogue-discovery-api.md](./contracts/catalogue-discovery-api.md)

## Setup

```bash
pnpm --filter @chitrapata/database exec prisma migrate deploy
pnpm --filter @chitrapata/database generate   # stop API first if Windows file lock
pnpm --filter @chitrapata/api dev
```

Ensure news agent env remains enabled (`NEWS_AGENT_*` from 009).

## Validation scenarios

### 1. Create once + pending (SC-001, SC-009)

1. Inject/fixture a discovery: Kannada title + year (or company/person/external ID), unknown to catalogue.
2. Trigger News Agent run (startup/scheduled/manual).
3. Expect exactly one `Movie` with `publicationStatus=PENDING_REVIEW`.
4. Public `GET /api/movies` does **not** list it; admin list does.
5. Re-run with same discovery → still one movie (no duplicate).

### 2. Title-only skip (FR-013)

1. Discovery with title only (no discriminator).
2. Expect `moviesSkipped` incremented; no new Movie.

### 3. Enrich public movie (SC-002 / SC-003)

1. Existing `PUBLIC` movie; high-priority evidence updates a safe field → field updates + Evidence.
2. Weaker source conflicts with official/verified field → value unchanged; conflict/pending review recorded.

### 4. Media/event ≠ new movie (SC-004)

1. Poster/trailer/casting signal for a known film.
2. Expect enrichment/event path; movie count unchanged.

### 5. Name-only person skip (SC-005)

1. Credit is a common name only.
2. Expect `peopleSkipped`; no new Person; no false merge.

### 6. Cap 25 (SC-010)

1. Supply >25 candidates in a test harness.
2. Expect at most 25 processed this run; remainder available later.

### 7. Admin approve (SC-008)

1. `POST /api/admin/movies/:id/publication` `{ "action": "approve" }`.
2. Movie becomes `PUBLIC` and appears on public API within one refresh.

### 8. Failed-run recovery (SC-006)

1. Fail mid-catalogue phase after create; restart/re-run.
2. Duplicate count for that identity remains 1.

## Automated checks

```bash
pnpm test:intelligence
# plus targeted API/admin checks as added in tasks
```

## Done when

- [ ] Pending creates + public filter work
- [ ] Dedupe / conflict / person-skip / 25-cap tests pass
- [ ] NewsAgentRun shows catalogue counters
- [ ] Monthly pipeline still enabled; no second news/catalogue scheduler
