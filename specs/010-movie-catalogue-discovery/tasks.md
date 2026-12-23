# Tasks: Movie Catalogue Discovery & Enrichment

**Input**: Design documents from `/specs/010-movie-catalogue-discovery/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included — FR-018 and clarifications require automated coverage for create-once, enrichment, duplicates, conflicts, cast/crew matching, release-date changes, failed-run recovery, pending default, title+discriminator gate, name-only person skip, and 25-candidate cap.

**Organization**: Tasks grouped by user story for independent delivery.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no incomplete-task dependencies)
- **[Story]**: `[US1]`…`[US4]` for user-story phases only
- Include exact file paths in descriptions

## Path Conventions

Monorepo: `packages/intelligence/src/`, `packages/database/prisma/`, `apps/api/src/`, `apps/web/src/pages/admin/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm integration points with News Agent (009) and scaffold the enrichment module

- [x] T001 Confirm News Agent schedule path remains the only scheduler in `apps/api/src/main.ts` and `packages/intelligence/src/agent/newsScheduler.ts` (no second catalogue cron)
- [x] T002 [P] Create stub `packages/intelligence/src/agent/catalogueEnrichment.ts` exporting placeholder types (`DiscoveryCandidate`, `CatalogueEnrichmentStats`) per plan structure
- [x] T003 [P] Inventory reuse points in `packages/intelligence/src/agent/runner.ts`, `packages/intelligence/src/services/entityResolution.ts`, `packages/intelligence/src/services/confidence.ts`, `packages/intelligence/src/services/changeDetection.ts`, and `packages/intelligence/src/services/releaseDateAuthority.ts` for shared match/evidence helpers

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Publication gate + run counters + shared match helpers required by all stories

**⚠️ CRITICAL**: Complete before US1–US4 implementation

- [x] T004 Add Prisma enum `MoviePublicationStatus` (`PUBLIC` | `PENDING_REVIEW` | `REJECTED`) and field `Movie.publicationStatus` defaulting appropriately in `packages/database/prisma/schema.prisma` per `data-model.md` (migration MUST backfill existing rows to `PUBLIC`)
- [x] T005 [P] Add catalogue counter columns to `NewsAgentRun` in `packages/database/prisma/schema.prisma`: `moviesDiscovered`, `moviesCreated`, `moviesEnriched`, `fieldsChanged`, `moviesSkipped`, `peopleLinked`, `peopleSkipped`, `conflictsDetected`, `updatesProposed` (all Int default 0)
- [x] T006 Create and apply Prisma migration under `packages/database/prisma/migrations/` for T004–T005
- [x] T007 Extend `NewsAgentStats` and `mapStatsToRunCounters` in `packages/intelligence/src/agent/newsRunner.ts` / `packages/intelligence/src/agent/newsScheduler.ts` to persist the new catalogue counters on `NewsAgentRun`
- [x] T008 [P] Extend movie matching in `packages/intelligence/src/services/entityResolution.ts` (or a thin wrapper in `catalogueEnrichment.ts`) to consider `EntityAlias`, optional year, and external IDs; matching MUST include `PENDING_REVIEW` movies so monthly + news paths cannot double-create
- [x] T009 Implement shared create-gate helper `hasCreateDiscriminator(candidate)` in `packages/intelligence/src/agent/catalogueEnrichment.ts`: require title plus at least one of year, production company, key person, or external ID
- [x] T010 Export new catalogue helpers from `packages/intelligence/src/index.ts`

**Checkpoint**: Schema migrated; counters/match/discriminator helpers ready

---

## Phase 3: User Story 1 — Discover and create a new Kannada movie once (Priority: P1) 🎯 MVP

**Goal**: News Agent catalogue phase creates at most one pending movie per new discovery (title+discriminator), skips title-only, caps at 25 candidates, never creates duplicates on repeat/restart

**Independent Test**: Unknown film with title+year → one `PENDING_REVIEW` movie; repeat → still one; title-only → skip; >25 candidates → process ≤25

### Tests for User Story 1

- [x] T011 [P] [US1] Unit tests for create-once + discriminator gate + title-only skip in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`
- [x] T012 [P] [US1] Unit tests that catalogue phase processes at most **25** candidates per run in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`
- [x] T013 [P] [US1] Unit/integration tests that second identical discovery does not create a second Movie (including after forced mid-run failure/restart) in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`

### Implementation for User Story 1

- [x] T014 [US1] Implement discovery-candidate extraction from news items / configured sources in `packages/intelligence/src/agent/catalogueEnrichment.ts` (reuse headline/entity extractors from `packages/intelligence/src/discovery/news.ts` where possible)
- [x] T015 [US1] Implement match-or-create path in `packages/intelligence/src/agent/catalogueEnrichment.ts`: on no match and discriminator present, `prisma.movie.create` with `publicationStatus=PENDING_REVIEW`, stable slug/identity, only evidenced fields set (unknown unset); never invent facts
- [x] T016 [US1] Wire catalogue phase into `packages/intelligence/src/agent/newsRunner.ts` after article ingest (same run); enforce 25-candidate cap; do not introduce a separate scheduler
- [x] T017 [US1] Ensure poster/trailer/casting/release signals about a **matched** film do not create a new Movie in `catalogueEnrichment.ts` (treat as enrich/skip-create)
- [x] T018 [US1] Filter public catalogue queries in `apps/api/src/routes/movies.ts` to exclude `PENDING_REVIEW` and `REJECTED` (`publicationStatus = PUBLIC` only)

**Checkpoint**: US1 MVP — pending create-once + public filter

---

## Phase 4: User Story 2 — Enrich existing movies with reliable evidence only (Priority: P1)

**Goal**: Matched movies get evidence-backed field updates; weaker sources never overwrite stronger/verified data; conflicts marked disputed/pending review; change history preserved

**Independent Test**: High-priority update applies with Evidence; weaker conflict leaves official value and flags conflict; release-date changes follow authority rules

### Tests for User Story 2

- [x] T019 [P] [US2] Tests that reliable enrichment updates an allowed field and stores Evidence in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`
- [x] T020 [P] [US2] Tests that weaker evidence cannot overwrite stronger/official/manually verified values and records Conflict / disputed state in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`
- [x] T021 [P] [US2] Tests for release-date change handling via `releaseDateAuthority` integration in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`

### Implementation for User Story 2

- [x] T022 [US2] Implement enrich path in `packages/intelligence/src/agent/catalogueEnrichment.ts` using `detectChanges`, `detectConflicts`, `scoreConfidence`/`canAutoApprove`, and `decideReleaseDateUpdate` (mirror `packages/intelligence/src/agent/runner.ts` semantics)
- [x] T023 [US2] Persist `Evidence`, `ChangeRecord`, and `AIUpdate` (or open `Conflict`) for proposed/applied/disputed fields; auto-apply only safe high-confidence fields on **PUBLIC** movies; never fabricate values
- [x] T024 [US2] Apply source-priority rules from `packages/intelligence/src/config/sourceWeights.ts` so official/primary outranks reputable news, which outranks unverified claims
- [x] T025 [US2] Keep enrichment of already-PUBLIC movies from forcing `publicationStatus` back to `PENDING_REVIEW`

**Checkpoint**: US2 — evidence-safe enrichment independently verifiable

---

## Phase 5: User Story 3 — Link cast and crew without false person merges (Priority: P2)

**Goal**: Reliable person matches link via MovieCast/MovieCrew; name-only credits skipped and logged; no merge on bare name; create Person only with stronger identity

**Independent Test**: Known actor links; common-name-only credit increments `peopleSkipped` with no Person create

### Tests for User Story 3

- [x] T026 [P] [US3] Tests that reliable person match links cast/crew without duplicate Person in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`
- [x] T027 [P] [US3] Tests that name-only credits skip create/link and log `peopleSkipped` in `packages/intelligence/src/agent/catalogueEnrichment.test.ts`

### Implementation for User Story 3

- [x] T028 [US3] Implement person credit handling in `packages/intelligence/src/agent/catalogueEnrichment.ts` using `matchPersonName` with thresholds beyond bare name for create; name-only → skip + log
- [x] T029 [US3] On reliable match, upsert `MovieCast` / `MovieCrew` in Prisma with available role/character; do not call admin-style auto-create-from-name helpers

**Checkpoint**: US3 — safe people linking

---

## Phase 6: User Story 4 — Traceable runs and catalogue visibility (Priority: P2)

**Goal**: Run logs carry catalogue counters; admins can approve/reject pending movies; public sees only PUBLIC; status API shows counters; monthly pipeline remains enabled

**Independent Test**: After a mutating run, `NewsAgentRun` has create/enrich/skip/conflict counts; approve makes movie public; unauthenticated public list hides pending

### Tests for User Story 4

- [x] T030 [P] [US4] Tests that catalogue counters map onto `NewsAgentRun` / status summary in `packages/intelligence/src/agent/newsScheduler.test.ts` or `catalogueEnrichment.test.ts`
- [x] T031 [P] [US4] Contract/unit tests for admin publication approve/reject behavior documented against `specs/010-movie-catalogue-discovery/contracts/catalogue-discovery-api.md` (handler tests under `apps/api/` if harness exists, otherwise pure status-transition helper tests in intelligence)

### Implementation for User Story 4

- [x] T032 [US4] Implement `POST /api/admin/movies/:idOrSlug/publication` with body `{ action: "approve" | "reject" }` in `apps/api/src/routes/admin.ts` (requireAdmin): approve → `PUBLIC`, reject → `REJECTED`
- [x] T033 [US4] Surface pending filter/badge on `apps/web/src/pages/admin/AdminMoviesPage.tsx` for `PENDING_REVIEW` movies
- [x] T034 [US4] Extend `getNewsAgentStatus` payload in `packages/intelligence/src/agent/newsScheduler.ts` and `apps/api/src/routes/adminNewsAgent.ts` to include catalogue counters from the latest run
- [x] T035 [P] [US4] Optionally show catalogue counters on `apps/web/src/pages/admin/IntelligenceCenterPage.tsx` (non-blocking if skipped; prefer counters on news-agent status first)
- [x] T036 [US4] Verify monthly scheduler remains enabled in `apps/api/src/main.ts` / env defaults; document shared uniqueness expectation (match includes pending) in code comments near create path

**Checkpoint**: US4 — ops visibility + admin approve

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: FR-018 suite green and quickstart validation

- [x] T037 [P] Run `pnpm test:intelligence` and fix failures covering FR-018 + SC-001–010 cases
- [x] T038 [P] Typecheck/build touched packages (`@chitrapata/intelligence`, `@chitrapata/api`, `@chitrapata/database`) after stopping API if Windows Prisma generate lock occurs
- [x] T039 Walk `specs/010-movie-catalogue-discovery/quickstart.md` scenarios (pending create, public filter, approve, conflict, person skip, 25-cap)
- [x] T040 [P] Grep for accidental second catalogue scheduler or MongoDB catalogue store and remove if introduced

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately
- **Foundational (Phase 2)**: After Setup — **BLOCKS** all stories
- **US1 (Phase 3)**: After Foundational — MVP create-once + public filter
- **US2 (Phase 4)**: After Foundational; shares `catalogueEnrichment.ts` with US1
- **US3 (Phase 5)**: After Foundational; best after US1 match path exists
- **US4 (Phase 6)**: After Foundational; needs pending movies from US1 for approve UX
- **Polish (Phase 7)**: After desired stories

### User Story Dependencies

- **US1 (P1)**: After Phase 2
- **US2 (P1)**: After Phase 2; coordinate on `catalogueEnrichment.ts`
- **US3 (P2)**: After Phase 2; uses same enrichment module
- **US4 (P2)**: After Phase 2; depends on `publicationStatus` + counters from Phase 2/US1

### Parallel Opportunities

- T002–T003, T004–T005 foundation [P]
- US1 tests T011–T013 [P]; US2 tests T019–T021 [P]; US3 tests T026–T027 [P]; US4 tests T030–T031 [P]
- Polish T037–T038, T040 [P]

---

## Parallel Example: User Story 1

```bash
Task: "T011 create-once / discriminator tests in packages/intelligence/src/agent/catalogueEnrichment.test.ts"
Task: "T012 25-cap tests in packages/intelligence/src/agent/catalogueEnrichment.test.ts"
Task: "T013 dedupe/recovery tests in packages/intelligence/src/agent/catalogueEnrichment.test.ts"
# Then T014→T018 sequentially
```

## Parallel Example: User Story 2

```bash
Task: "T019 enrichment + Evidence tests in packages/intelligence/src/agent/catalogueEnrichment.test.ts"
Task: "T020 conflict preservation tests in packages/intelligence/src/agent/catalogueEnrichment.test.ts"
Task: "T021 release-date authority tests in packages/intelligence/src/agent/catalogueEnrichment.test.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup  
2. Phase 2 Foundational (publicationStatus + counters + match/discriminator)  
3. Phase 3 US1 create-once pending + public filter  
4. **STOP**: validate SC-001 / SC-009 / SC-010  

### Incremental Delivery

1. Foundation → US1 (create) → US2 (enrich) → US3 (people) → US4 (approve/status) → Polish  

### Parallel Team Strategy

After Foundational: Dev A US1 create path; Dev B US2 evidence enrich; Dev C US4 admin approve + public filter (can start once T004/T018 exist).

---

## Notes

- [P] = different files, no incomplete dependencies
- Do **not** add a second scheduler or MongoDB catalogue
- Clarifications: pending creates; title+discriminator; monthly stays on; name-only person skip; 25/run
- Suggested MVP: **Phases 1–3 (US1)** after Foundational
- Format: all tasks use `- [ ]`, Task ID, optional `[P]`/`[USn]`, and file paths

---

## Phase 8: Convergence

**Purpose**: Close remaining gaps after `/speckit-implement` — news→catalogue extraction for trailer/media headlines, create when media-release evidence exists, public search publication filter, regression coverage (Sankeerthana-class cases).

- [x] T041 CRITICAL Fix `extractFilmTitleFromHeadline` in `packages/intelligence/src/discovery/google.ts` so headlines like `Title - Official Trailer|Teaser|Poster | …` yield the film title (do not over-strip at the first dash before media patterns) per US1/AC1, US1/AC5, T014 (partial)
- [x] T042 Extend discovery candidates in `packages/intelligence/src/agent/catalogueEnrichment.ts` to detect official trailer/teaser/poster release signals and treat title + that media-release evidence as a create discriminator (still skip bare title-only; never invent synopsis/cast) per US1/AC1, FR-006, FR-013 (partial)
- [x] T043 Ensure unmatched trailer/media candidates create one `PENDING_REVIEW` Movie (dedupe on retry) and matched titles enrich without a second Movie in `catalogueEnrichment.ts` per US1/AC2, US1/AC5, FR-005, FR-012 (partial)
- [x] T044 Filter public `GET /api/search` movie results in `apps/api/src/routes/search.ts` to `publicationStatus = PUBLIC` only so pending agent creates stay off public surfaces per FR-005, FR-016, SC-008, US4/AC2 (contradicts)
- [x] T045 [P] Add regression tests in `packages/intelligence/src/services/core.test.ts` and/or `packages/intelligence/src/agent/catalogueEnrichment.test.ts` for: trailer headline title extract; create-once from title+media signal; rematch/no duplicate; title-only still skips per FR-018, SC-001, SC-004 (missing)

---

## Phase 9: Convergence

**Purpose**: Close the shared news→catalogue gap where person-led shooting headlines mis-extract the film title (e.g. “Person begins shooting for … Kannada film TITLE”), so identifiable Kannada films are created/linked once for all sources — not title-specific workarounds. Add explicit outcomes, article linking, and safe historical backfill.

- [x] T046 CRITICAL Fix `extractFilmTitleFromHeadline` in `packages/intelligence/src/discovery/google.ts` so person-led patterns (`begins/starts shooting for … (Kannada) film/movie TITLE`, possessive `Name's film TITLE`, `titled TITLE`) extract the film title — never the leading person name — per US1/AC1, FR-002, FR-013 (contradicts)
- [x] T047 Extract key people from shooting/casting headlines in `packages/intelligence/src/discovery/people.ts` and `news.ts` (leading name before begins/starts shooting; possessive star) and pass them as `keyPerson` / `personCredits` on discovery candidates in `catalogueEnrichment.ts` per FR-013, US1/AC3 (partial)
- [x] T048 Treat evidenced production-commencement (begins/starts/wraps shooting, goes on floors) as a create discriminator with title (still skip bare title-only; never invent facts) and link matching `NewsArticle` rows by `sourceUrl` after create/enrich in `catalogueEnrichment.ts` per FR-005, FR-012, FR-013 (partial)
- [x] T049 Record explicit per-candidate outcomes (`MOVIE_CREATED` / `MOVIE_UPDATED` / `EXISTING_MOVIE_LINKED` / `REVIEW_REQUIRED` / `NO_MOVIE_ENTITY` / `MOVIE_SKIPPED_NO_DISCRIMINATOR` / `MOVIE_PROCESSING_FAILED`) on catalogue stats/sample — news notification must not imply movie create — per FR-015, SC-007 (missing)
- [x] T050 Add idempotent bounded historical backfill (`backfillCatalogueFromNews`) reusable from admin API + CLI script; default no historical IMPORTANT_CINEMA_NEWS spam; reuse same extract/match/create path per FR-001, FR-014 (missing)
- [x] T051 [P] Regression tests for person-led shooting headlines, titled/goes-on-floors, create-once with key person, title-only skip, article link, backfill dry-run/idempotency per FR-018, SC-001 (missing)

---

## Phase 10: Convergence

**Purpose**: Evidence-backed title extraction from article pages (meta/OG/JSON-LD), structured extraction decisions with confidence, refuse generic/platform titles as movies, dry-run audit of suspicious pending catalogue rows — without a new feature directory or title-specific hardcodes.

- [x] T052 CRITICAL Add structured movie-title extraction (`candidateTitle`, `confidence`, `contentType`, `developmentType`, `supportingEvidence`, `decisionReason`) in `packages/intelligence/src/discovery/` and use it from catalogue candidate building so AI/heuristic output is never treated as DB truth per FR-006, FR-007, FR-013 (missing)
- [x] T053 Fetch and normalize source article pages (timeouts, redirects, OG/meta/JSON-LD + main text excerpt) in a shared discovery helper; prefer page-supported titles over RSS-headline-only when evidence agrees; do not invent fields per FR-006, FR-007, plan: discovery (missing)
- [x] T054 Reject low-confidence / non-movie candidates (platform names, generic “New Kannada Movie Trailer…”, development phrases as titles) before create; keep news ingestion independent when enrichment fails per FR-005, FR-012, FR-013, US1/AC4 (partial)
- [x] T055 Add dry-run audit of `PENDING_REVIEW` movies whose titles look like platform/meta noise (report only; no auto-delete/merge) plus optional repair linking news to better matches — CLI + admin endpoint per FR-015, FR-019 (missing)
- [x] T056 Persist/expose per-candidate enrichment outcomes separately from news-article success on catalogue stats (already partial) and document retry via existing backfill per FR-015, SC-007 (partial)
- [x] T057 [P] Regression tests: OTT/release headlines → real title; generic trailer headline → no create; platform-as-title rejected; page-meta agreement; audit dry-run shape per FR-018 (missing)

---

## Phase 11: Convergence

**Purpose**: Operator bulk-approve for news catalogue Needs Review queues (pending publication movies + Intelligence AIUpdate proposals) without a new feature directory.

- [x] T058 Add `POST /api/admin/movies/publication/approve-all` in `apps/api/src/routes/admin.ts` (reuse single-approve status transition + NEW_MOVIE notify) per FR-016, US4 (missing)
- [x] T059 Add Approve all + per-item Approve/Reject on Admin Movies Pending review filter in `apps/web/src/pages/admin/AdminMoviesPage.tsx` per FR-016, US4 (missing)
- [x] T060 Add `POST /api/intelligence/updates/approve-all` and Approve all on Intelligence Center Needs Review in `apps/api/src/routes/intelligence.ts` + `IntelligenceCenterPage.tsx` per FR-016 (missing)
- [x] T061 Document bulk approve endpoints in `specs/010-movie-catalogue-discovery/contracts/catalogue-discovery-api.md` (missing)
