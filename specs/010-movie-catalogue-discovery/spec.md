# Feature Specification: Movie Catalogue Discovery & Enrichment

**Feature Branch**: `010-movie-catalogue-discovery`

**Created**: 2026-10-09

**Status**: Draft

**Input**: User description: Extend the existing C2A News Intelligence Agent into a Kannada Movie Catalogue Intelligence Agent without creating a separate scheduler — discover and match Kannada films, create or enrich catalogue records with evidence-backed fields only, prevent duplicates, resolve conflicts safely, link people reliably, log outcomes on the existing run record, expose via current API/UI, and test thoroughly.

## Clarifications

### Session 2026-10-09

- Q: When the agent creates a brand-new movie from a discovery, should that movie become publicly visible immediately under normal catalogue rules, or stay hidden until a human approves it? → A: Create immediately, but keep unpublished / pending review until an admin approves; enrichment of already-public movies may still apply under evidence rules.
- Q: If a source only gives a film title (and almost no other facts), should the agent still create a pending movie record, or wait until there is at least one more identifying detail? → A: Create pending only if title plus at least one extra discriminator (year, production company, key person, or external ID); title-only with no discriminator is skipped and logged.
- Q: While this News Agent catalogue phase is live, what should happen to the existing monthly film-intelligence discovery pipeline? → A: Keep monthly discovery running; both write through the same uniqueness and evidence rules.
- Q: When a cast or crew credit is only a common personal name with no stronger identity clues, should the agent skip linking, create a new person, or attach a weak “unverified name” credit without a person record? → A: Skip create/link; log skipped credit; do not create a person from name alone.
- Q: How many new film discoveries should one News Agent run attempt to process for catalogue create/enrich before stopping that phase? → A: 25 candidates per run.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Discover and create a new Kannada movie once (Priority: P1)

As Chitrapata, when the existing News Agent runs, it discovers newly announced or otherwise published Kannada film titles from configured sources, matches them against the catalogue, and creates a single new movie record when no match exists — using only verified available facts and a stable identity so repeats never duplicate the film.

**Why this priority**: Acceptance requires a newly discovered film to be created once; without creation + dedupe, the catalogue cannot grow automatically.

**Independent Test**: Feed a source item for a film not in the catalogue; after one agent run, exactly one movie exists; a second identical discovery does not create another.

**Acceptance Scenarios**:

1. **Given** a configured source announces a Kannada film not present in the catalogue, **When** the existing News Agent executes, **Then** one movie record is created with a stable canonical identity and only fields supported by available evidence (unknown fields remain unset), and the movie remains **unpublished / pending review** until an admin approves it for public view.
2. **Given** the same announcement is seen again on a later run, **When** the agent executes, **Then** no second movie is created (idempotent upsert / uniqueness).
3. **Given** an announcement with a film title plus at least one discriminator (year, production company, key person, or external ID), **When** the agent executes, **Then** a pending movie may be created and left incomplete for later enrichment.
4. **Given** an announcement with only a title and no discriminator, **When** the agent executes, **Then** no movie is created; the skip is logged on the run record.
5. **Given** a poster, trailer, casting note, or release-date change about an existing film, **When** the agent executes, **Then** it does not create a new movie; it treats the signal as enrichment or an event about the existing film.

---

### User Story 2 - Enrich existing movies with reliable evidence only (Priority: P1)

As the catalogue, when a discovery matches an existing movie, only fields backed by sufficiently reliable new evidence are updated; weaker sources never overwrite stronger or manually verified data; conflicts are marked for review instead of arbitrary choice.

**Why this priority**: Acceptance requires existing movies to be enriched with verified updates without corrupting trusted catalogue data.

**Independent Test**: Match a known film; apply a high-priority update to one field; attempt a weaker conflicting update and confirm the official/stronger value is preserved and the conflict is flagged.

**Acceptance Scenarios**:

1. **Given** a discovery matches an existing movie by title/aliases/year/company/external IDs/people, **When** reliable new evidence supports an unset or updatable field, **Then** that field is updated and evidence (source, confidence/verification, publication date, last-verified time) is stored.
2. **Given** an official or primary source already set a field, **When** a weaker source claims a different value, **Then** the official value is not replaced; the conflict is marked disputed or pending review.
3. **Given** important fields change, **When** an update is applied, **Then** change history for those fields is preserved.
4. **Given** evidence is insufficient to invent cast, dates, or other facts, **When** the agent runs, **Then** it does not fabricate values to fill gaps.

---

### User Story 3 - Link cast and crew without false person merges (Priority: P2)

As the people catalogue, discoveries reuse existing person records when identification is reliable and create new person records only when justified — never merging people on bare name alone — and link them to movies with roles where the schema supports it.

**Why this priority**: Wrong person merges damage the photography/profiles differentiator and filmography accuracy.

**Independent Test**: Enrich a film with a known actor already in the catalogue (link only); introduce an ambiguous new name without enough evidence (do not merge or falsely create duplicates beyond policy).

**Acceptance Scenarios**:

1. **Given** a cast/crew credit that reliably identifies an existing person, **When** the agent processes it, **Then** the existing person is linked to the movie with the available role information.
2. **Given** only a shared common name without strong identifying evidence, **When** the agent processes it, **Then** it does not merge distinct people, does not create a new person from the name alone, and logs a skipped credit on the run.
3. **Given** a new person is sufficiently identifiable (beyond bare name), **When** no match exists, **Then** a new person record may be created and linked.

---

### User Story 4 - Traceable runs and catalogue visibility (Priority: P2)

As an operator and as a reader, every agent execution records created movies, enriched movies, changed fields, skipped updates, conflicts, and errors on the existing News Agent run log, and accepted catalogue changes appear through the existing C2A product surfaces under current auth and publication rules.

**Why this priority**: Acceptance requires all changes to be traceable to source evidence and usable via current API/UI.

**Independent Test**: After a run, inspect the run record for create/enrich/conflict/skip counts; open an existing public or admin catalogue view and see the new/updated film according to publication settings.

**Acceptance Scenarios**:

1. **Given** a completed agent run that created and enriched films, **When** the run status is inspected, **Then** created, enriched, changed-field, skipped, conflict, and error outcomes are recorded on that run.
2. **Given** a newly agent-created movie that is still pending review, **When** a public visitor uses the catalogue API/UI, **Then** that movie is not shown publicly until an admin approves it; already-public movies enriched with verified updates remain visible under current rules.
3. **Given** an admin has approved a pending agent-created movie, **When** a visitor uses the existing catalogue API/UI, **Then** they see the movie without a separate catalogue product.
4. **Given** the News Agent scheduler already runs on its configured cadence, **When** this catalogue capability is enabled, **Then** it uses that same scheduler — no second independent scheduler is introduced.

---

### Out of Scope

- Creating a second agent process or a separate recurring scheduler for catalogue work.
- Replacing the current movie/person catalogue wholesale.
- Overwriting manually verified catalogue data with weaker automated claims.
- Generating fictional plot, cast, dates, or media to fill missing fields.
- Building a new public UI product beyond exposing data through existing C2A API/UI patterns.

### Edge Cases

- Same film announced under English title, Kannada title, and transliteration variants → one match / one record.
- Remake or same title in different years → match must consider year and other discriminators to avoid wrong merge.
- Incomplete announcement with title plus discriminator → pending create allowed; title-only with no discriminator → skip and log; never invent synopsis/cast.
- Source outage mid-run → run finalizes with errors recorded; restart does not duplicate movies (idempotent recovery).
- Conflicting release dates from equal-tier sources → mark disputed/pending review, do not pick arbitrarily.
- News about songs/trailers/posters for a known film → enrich or attach media/events; do not create a new movie.
- Person name collision (two actors, same name) → require stronger identity signals before link/create; bare name alone → skip and log.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST extend the existing C2A News Intelligence Agent execution path to perform Kannada movie catalogue discovery and enrichment; it MUST NOT introduce a separate catalogue scheduler. The existing monthly film-intelligence discovery pipeline MUST remain enabled; both paths MUST share the same uniqueness and evidence-priority rules so they do not create conflicting duplicate movies.
- **FR-002**: On each eligible agent execution, System MUST attempt to discover newly announced, in-production, completed, upcoming, and released Kannada movies from configured sources, processing at most **25** catalogue discovery candidates per run (remaining candidates deferred to later runs).
- **FR-003**: System MUST match each discovery against the existing movie catalogue using canonical title, Kannada title, transliterations, aliases, release year, production company, external IDs, and associated people where available.
- **FR-004**: When a match exists, System MUST update only fields supported by sufficiently reliable new evidence and MUST NOT replace stronger/official or manually verified values with weaker evidence.
- **FR-005**: When no match exists, System MUST create a movie record from available verified information using a stable canonical identifier and uniqueness constraints so duplicates cannot be created by repeats or restarts; newly created movies MUST default to **unpublished / pending review** and MUST NOT appear in public catalogue surfaces until an admin approves them.
- **FR-019**: System MUST allow an authenticated admin to approve (publish) or reject a pending agent-created movie using existing admin/auth conventions; enrichment of movies that are already public MAY apply under FR-004 without requiring re-approval of the whole movie.
- **FR-006**: System MUST populate structured catalogue fields only where the existing schema supports them and evidence exists (titles/aliases, language, synopsis, genres, cast/crew/roles, director, producer, writer, production company, production status, filming dates, release date, theatrical/OTT details, runtime, certification, poster, teaser, trailer, official links); unknown fields remain unset/null.
- **FR-007**: System MUST NEVER invent factual movie details to fill gaps.
- **FR-008**: System MUST store field-level source evidence including source identity, confidence or verification status, publication date, and last-verified timestamp, and MUST preserve change history for important fields.
- **FR-009**: System MUST apply source-priority rules: official/primary sources outrank reputable reporting, which outranks unverified claims.
- **FR-010**: When evidence conflicts without a clear higher-priority winner, System MUST mark the field disputed or pending review rather than choosing an arbitrary value.
- **FR-011**: System MUST reuse existing person records when identification is sufficiently reliable and MUST create new person records only when justified by signals beyond a bare common name (e.g. known external ID, unique alias match, or strong multi-signal match); System MUST NOT merge people based on name alone. Name-only credits MUST be skipped (no Person create/link) and logged as skipped updates.
- **FR-012**: System MUST distinguish a new movie from a new event or media update about an existing movie (posters, trailers, songs, casting announcements, release-date changes must not create duplicate movies).
- **FR-013**: System MUST support incomplete announcements that include a title **plus at least one** of: release year, production company, key person, or external ID — creating a pending movie when unmatched, with later enrichment on subsequent runs. Title-only discoveries with no discriminator MUST be skipped and logged (not created).
- **FR-014**: Catalogue create/update operations MUST be idempotent; repeated source results and process restarts MUST NOT create duplicate movies or people beyond intended unique records.
- **FR-015**: System MUST record created movies, enriched movies, changed fields, skipped updates, conflicts, and errors on the existing News Agent run execution record/logs.
- **FR-016**: Approved/public movie information MUST be available through the existing C2A API and UI; pending agent-created movies MUST be visible to admins for review and MUST respect current authentication and publication settings for public visitors.
- **FR-017**: Schema changes, if any, MUST be backward-compatible additions that inspect and reuse existing movie and person models; System MUST NOT replace the current catalogue wholesale.
- **FR-018**: Automated tests MUST cover: new movie creation; existing movie enrichment; duplicate prevention; conflicting evidence; cast/crew matching; release-date changes; recovery after a failed run without duplicates.

### Key Entities

- **Catalogue Movie**: Existing (or newly created) Kannada film record with structured metadata and uniqueness/canonical identity.
- **Person**: Cast/crew identity linked to movies with roles when known.
- **Discovery Candidate**: A film signal extracted from a configured source before match/create.
- **Field Evidence**: Provenance for a catalogue field (source, confidence/verification, published/verified times).
- **Field Change / Conflict**: History entry or disputed/pending-review state when values differ across evidence tiers.
- **News Agent Run**: Existing execution record extended with catalogue create/enrich/skip/conflict/error outcomes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a film not previously in the catalogue, a single qualifying discovery results in exactly **1** movie record after the first successful run, and **0** additional movies after a second identical run.
- **SC-002**: When reliable evidence updates an allowed field on a matched movie, that field reflects the new value and retains source evidence after one run in ≥95% of controlled test cases.
- **SC-003**: When weaker evidence conflicts with official/manually verified data, the stronger value remains unchanged and a disputed/pending-review marker is present in 100% of conflict test cases.
- **SC-004**: Posters/trailers/casting/release-date updates about a known film create **0** new movie records in duplicate-prevention tests.
- **SC-005**: Person matching never merges two distinct people solely because they share a name in name-collision test fixtures.
- **SC-006**: After a forced mid-run failure and restart, duplicate movie count for the same discovery remains unchanged (no extra rows).
- **SC-007**: Every catalogue-affecting run records create/enrich/skip/conflict/error outcomes on the existing run log in 100% of test runs that mutate or attempt to mutate the catalogue.
- **SC-010**: Under test configuration, a single run processes no more than **25** catalogue discovery candidates even when more are available.
- **SC-008**: Newly agent-created movies are **not** visible on public catalogue surfaces until admin approval; after approval, they appear within one refresh. Verified enrichments to already-public movies appear on public surfaces within one refresh after a successful run.
- **SC-009**: In tests, 100% of first-time agent-created movies start in pending-review / unpublished state.

## Assumptions

- “MongoDB movie catalogue” in the request maps to the project’s existing catalogue store (PostgreSQL via the current data layer); no new document database is introduced.
- Catalogue discovery/enrichment runs as an additional phase inside the existing News Agent execution (same lock, schedule, and `NewsAgentRun` record), capped at **25** candidates per run so a 10-minute cadence remains safe.
- The existing monthly film-intelligence discovery pipeline stays **enabled** alongside this News Agent catalogue phase; both must obey the same uniqueness and evidence-priority rules. Daily theatre/release intelligence remains unchanged unless it already touches the same fields (same priority rules apply). Later convergence of pipelines is optional follow-up, not required to ship this feature.
- “Manually verified” data is any catalogue field already marked verified/official/human-approved under existing product conventions; automation must not downgrade it with weaker evidence.
- Media attachments (poster/teaser/trailer) follow existing video/media models where present; inventing URLs is forbidden.
- Out-of-scope for this feature: a brand-new standalone catalogue product UI; approving pending movies SHOULD reuse existing admin CMS/movie editing or a minimal admin action, not a separate agent console.
- Agent-created movies default to pending review; enrichments to already-public titles follow evidence rules without forcing the whole title back to pending.
- Minimum create gate: title + ≥1 discriminator (year / production company / key person / external ID).
- Name-only cast/crew credits: skip Person create/link; log skip (raw name may remain in evidence text only).
