# Feature Specification: Full Movie Link Agent

**Feature Branch**: `005-full-movie-agent`

**Created**: 2026-10-02

**Status**: Draft

**Input**: User description: "Build an agent to pull the full movie video link from youtube and update"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Agent finds and updates full-movie links (Priority: P1)

An operator runs the Full Movie Agent against catalogue films that are missing a usable full-movie watch link. The agent searches YouTube for full-length matches for each film, scores candidates, and **updates** that movie’s video records with the best candidate so the catalogue can later offer Watch full movie after review.

**Why this priority**: This is the core ask—automated pull and update of full-movie links so operators do not paste URLs one by one for hundreds of titles.

**Independent Test**: Run the agent for a small set of known films that have legitimate full movies on YouTube and no approved full-movie link yet; confirm each film’s record is updated with a candidate link tied to the correct title, and public Watch full movie remains hidden until approval.

**Acceptance Scenarios**:

1. **Given** a catalogue film has no approved full-movie link, **When** the agent runs for that film (or a batch including it), **Then** it searches YouTube for a full-movie match and associates a candidate with that film.
2. **Given** a strong full-movie match is found, **When** the agent finishes that film, **Then** the movie’s video data is updated (new or refreshed candidate) with enough detail for an operator to review (title, channel, length when known, source link).
3. **Given** the agent updates a film with a candidate, **When** a visitor opens the public movie page before approval, **Then** Watch full movie is still not shown.
4. **Given** a film already has an approved full-movie link, **When** the agent runs in “missing only” mode, **Then** that film is skipped and its approved link is left unchanged.

---

### User Story 2 - Operator reviews agent updates before publish (Priority: P1)

After the agent updates candidates, an operator reviews pending full-movie links in the existing movie admin experience, approves correct matches so Watch full movie becomes public, or rejects wrong matches so they are not shown.

**Why this priority**: YouTube results are often trailers, songs, or wrong films; publishing without review would harm trust.

**Independent Test**: After an agent run leaves pending candidates, approve one from admin and confirm public Watch full movie appears; reject another and confirm it never appears publicly.

**Acceptance Scenarios**:

1. **Given** the agent stored a pending full-movie candidate, **When** an admin opens that movie’s edit screen, **Then** they see the candidate and can approve or reject it.
2. **Given** an admin approves a candidate, **When** visitors open that movie page, **Then** Watch full movie is available using that link.
3. **Given** an admin rejects a candidate, **When** the agent later finds the same URL again, **Then** it does not re-promote that URL as a new publishable candidate without deliberate re-review.

---

### User Story 3 - Controlled batch runs and reporting (Priority: P2)

An operator can limit which films the agent processes (for example by year or maximum count), run a dry preview that reports matches without writing updates, and receive a short run report summarizing how many films were updated, skipped, or left without a match.

**Why this priority**: Safe rollouts and quota-friendly operation matter when processing a large catalogue.

**Independent Test**: Run a dry preview for five films and confirm a report of hits without catalogue changes; then apply with a small limit and confirm the report matches written updates.

**Acceptance Scenarios**:

1. **Given** the operator requests a dry run, **When** the agent completes, **Then** it reports potential matches without changing movie video records.
2. **Given** the operator sets a batch limit (and optional year filter), **When** the agent runs, **Then** it processes at most that many eligible films and stops cleanly.
3. **Given** a run finishes, **When** the operator opens the run report, **Then** they can see counts for found, updated, skipped, and no-match films.

---

### Edge Cases

- No YouTube match for a title → film left unchanged; counted as no-match in the report.
- Only trailer/teaser/song/review results → agent must not treat them as full-movie updates.
- Multiple plausible full-movie results → agent stores the best-scoring candidate (or top candidates) without auto-publishing.
- Film already has an approved full movie → skipped in missing-only runs; refresh mode must not silently replace an approved link without an explicit operator path.
- Previously rejected URL found again → skip re-creating as pending (or keep rejected) so operators are not spammed.
- External search quota or outage → agent stops or skips remaining films gracefully and reports the interruption; no partial corrupt updates.
- Wrong-language or non-Kannada “full movie” with a similar title → scoring and review must prevent easy false publish.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product MUST provide a Full Movie Agent that operators can run to search YouTube for full-length movie matches for catalogue films.
- **FR-002**: The agent MUST update the film’s stored video/link records with discovered full-movie candidates (create or refresh pending candidates) rather than only logging matches elsewhere.
- **FR-003**: The agent MUST NOT make a newly discovered link publicly watchable without operator approval (pending until approved).
- **FR-004**: The agent MUST prefer films that lack an approved full-movie link when run in the default missing-only mode.
- **FR-005**: The agent MUST avoid treating trailers, teasers, songs, shorts, reviews, and similar short-form results as full-movie candidates when scoring matches.
- **FR-006**: The agent MUST associate each candidate with the correct catalogue movie (title/year context) so admin review and public watch stay film-specific.
- **FR-007**: Operators MUST be able to approve or reject agent-updated candidates through the existing movie administration flow so Watch full movie appears only after approval.
- **FR-008**: Operators MUST be able to run the agent with dry-run (no writes), batch limits, and optional year scope.
- **FR-009**: Each agent run MUST produce a concise report of processed, updated, skipped, and unmatched films.
- **FR-010**: The agent MUST respect prior rejections of the same video link for a film and MUST NOT overwrite an approved full-movie link during missing-only runs.
- **FR-011**: When search services are unavailable or rate-limited, the agent MUST fail safely (stop or skip) without leaving inconsistent public watch state.

### Key Entities

- **Catalogue movie**: Existing film record the agent targets for link updates.
- **Full-movie candidate**: A YouTube full-length match proposed by the agent for a movie, with review state (pending / approved / rejected) and provenance useful for operators (title, channel, duration when known, discovery time).
- **Agent run report**: Summary of one agent execution (scope, counts, sample misses/hits).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a sample of at least 20 catalogue films known to have legitimate full movies on YouTube and no approved link, a single agent run updates pending candidates for at least 70% of those films.
- **SC-002**: After the agent updates candidates, 100% of those films still hide Watch full movie from visitors until an operator approves.
- **SC-003**: Operators can complete a dry-run preview for 10 films and understand match quality from the report in under 5 minutes without changing live data.
- **SC-004**: Fewer than 10% of randomly sampled auto-proposed candidates that operators review are obvious trailers/songs (false full-movie proposals) in a pilot batch of 50.
- **SC-005**: Approving an agent candidate makes Watch full movie available on that movie’s public page within one normal page refresh for visitors.
- **SC-006**: Re-running the agent in missing-only mode does not create duplicate pending rows for the same film+video link already pending or rejected.

## Assumptions

- The public Watch full movie experience and admin approve/reject flow from the earlier full-movie watch feature already exist or ship alongside this agent; this feature focuses on **agent pull + catalogue update**, not rebuilding the player.
- Target catalogue is Kannada cinema titles already in Chitrapata.
- “Update” means writing candidate full-movie video links onto the movie’s video records for review—not rewriting unrelated movie metadata (synopsis, cast, posters).
- Default mode is missing-only (films without an approved full-movie link); bulk refresh of already approved links is out of scope unless explicitly requested later.
- Discovery uses permitted YouTube/search access configured for the project; no scraping of private or login-walled content.
- Human approval remains required before public watch; the agent never auto-publishes.
- Operators are admins or trusted maintainers with access to run the agent and use movie admin.
