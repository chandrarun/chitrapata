# Feature Specification: YouTube Full Movie Watch

**Feature Branch**: `004-youtube-full-movie`

**Created**: 2026-10-02

**Status**: Draft

**Input**: User description: "Build a script to fetch the full movie link available on youtube and in the movie section provide an option to click to watch full movie and embed a youtube frame inside the application to watch the full movie."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Watch full movie on the movie page (Priority: P1)

A visitor opens a movie detail page. When an authorized full-movie YouTube link exists for that film, they see a clear **Watch full movie** action. Choosing it plays the film inside the app in an embedded player (not only an external tab), with controls typical for in-page video viewing and an easy way to close or leave the player.

**Why this priority**: This is the core user value—discovering and watching the film without leaving Chitrapata.

**Independent Test**: For a movie that already has a full-movie link stored, open its public page, use Watch full movie, and confirm the embedded player loads and plays that film; movies without a link must not show the action.

**Acceptance Scenarios**:

1. **Given** a movie has an approved full-movie YouTube link, **When** a visitor views that movie page, **Then** they see a Watch full movie option distinct from trailer playback.
2. **Given** the visitor activates Watch full movie, **When** the player opens, **Then** the full movie plays in an embedded frame within the application.
3. **Given** a movie has no full-movie link, **When** a visitor views that movie page, **Then** no Watch full movie option is shown (trailer/other media may still appear as today).
4. **Given** the embedded player is open, **When** the visitor closes it or navigates away, **Then** playback stops and the page returns to a normal browsing state.

---

### User Story 2 - Discover and store full-movie links (Priority: P1)

An operator runs a discovery process that searches YouTube for full-length versions of catalogue films and records candidate or approved links so the movie pages can offer Watch full movie. Results are reviewable so unofficial or wrong films are not published as watchable.

**Why this priority**: Without discovered and curated links, the watch UI has nothing to show for most titles.

**Independent Test**: Run the discovery process for a known film that has an official full movie on YouTube; confirm a link is stored and can be approved for public use; confirm a film with only trailers does not get a false full-movie link published.

**Acceptance Scenarios**:

1. **Given** films in the catalogue lack a full-movie link, **When** the discovery process runs, **Then** it searches YouTube for full-movie matches tied to those titles.
2. **Given** a candidate match is found, **When** it is saved, **Then** it is associated with the correct movie and marked so it is not shown publicly until approved (unless already trusted by explicit rule).
3. **Given** a candidate is wrong language, trailer-only, or unofficial, **When** an admin reviews it, **Then** they can reject it so it never appears as Watch full movie.
4. **Given** an admin approves a full-movie link, **When** visitors open that movie page, **Then** Watch full movie becomes available (Story 1).

---

### User Story 3 - Admin manage full-movie links (Priority: P2)

An admin can add, replace, clear, or approve a full-movie YouTube link for a movie from the existing movie edit experience, independently of automatic discovery.

**Why this priority**: Manual correction and official channel pastes are required when discovery misses or finds the wrong video.

**Independent Test**: As admin, set a full-movie YouTube URL on a movie, confirm it appears for visitors; clear it and confirm Watch full movie disappears.

**Acceptance Scenarios**:

1. **Given** an admin is editing a movie, **When** they save a valid YouTube full-movie URL, **Then** that link is stored as the film’s full-movie watch target.
2. **Given** an admin clears the full-movie link, **When** the public movie page loads, **Then** Watch full movie is hidden.
3. **Given** both a trailer and a full movie exist, **When** the public movie page loads, **Then** trailer and Watch full movie remain separate actions.

---

### Edge Cases

- Movie has a trailer but no full movie → only trailer (or existing) actions; no Watch full movie.
- Stored YouTube video becomes unavailable or private → player shows a clear failure state; Watch full movie may remain but must not crash the page.
- Discovery finds multiple “full movie” results → prefer the best match; do not auto-publish ambiguous or pirated-looking matches without approval.
- Short clips, songs, or trailers labeled loosely as “full movie” → must not be treated as full-movie watch targets.
- Mobile visitors → embedded watch works on small screens without covering essential navigation permanently after close.
- Duplicate discovery runs → do not create conflicting public links for the same movie without review.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product MUST allow visitors to start watching a full movie from the movie detail experience when an approved full-movie YouTube link exists for that film.
- **FR-002**: The product MUST play the full movie inside the application using an embedded YouTube player (not solely redirecting away as the only option).
- **FR-003**: The product MUST keep Watch full movie visually and functionally separate from trailer (and other short-form) playback.
- **FR-004**: The product MUST hide Watch full movie when no approved full-movie link is available.
- **FR-005**: The system MUST provide a repeatable discovery process that searches YouTube for full-length movie matches for catalogue films that lack an approved full-movie link.
- **FR-006**: Discovery MUST associate candidate links with the correct movie record and MUST NOT publish candidates to visitors until approved (manual approval required by default).
- **FR-007**: Discovery MUST prefer legitimate, official, or clearly authorized full-film uploads and MUST NOT treat trailers, teasers, songs, or short clips as full-movie links.
- **FR-008**: Admins MUST be able to add, replace, approve, reject, or remove a movie’s full-movie YouTube link without waiting for discovery.
- **FR-009**: Only one approved full-movie watch target MUST be active per movie at a time (replacing or clearing updates what visitors see).
- **FR-010**: The product MUST handle unavailable or blocked embeds with a user-visible error and without breaking the rest of the movie page.
- **FR-011**: Embedded playback MUST work on mobile and desktop viewports consistent with the site’s mobile-first experience.
- **FR-012**: The system MUST record enough provenance for discovered links (source search context / found URL / time) so admins can audit why a candidate was suggested.

### Key Entities

- **Movie**: Catalogue film; may have zero or one approved full-movie watch target, plus optional trailer and other short videos.
- **Full-movie watch link**: A YouTube video identity/URL bound to a movie, with approval state (candidate vs approved) and optional notes/provenance from discovery.
- **Discovery run**: A batch process that searched for full-movie links and produced candidates for review.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On movies with an approved full-movie link, visitors can open in-app playback in under 2 taps/clicks from the movie detail page.
- **SC-002**: At least 95% of movie pages without an approved full-movie link do not show a Watch full movie control (no false affordances).
- **SC-003**: For a sample of 20 catalogue titles known to have an official full film on YouTube, a single discovery run proposes a correct candidate for at least 70% of those titles (manual approval still required).
- **SC-004**: On a mid-range phone, embedded full-movie playback starts (player visible and buffering/playing) within 5 seconds under normal network conditions after the visitor chooses Watch full movie.
- **SC-005**: Admins can set or clear a full-movie link for a movie in under 1 minute from the existing movie management flow.
- **SC-006**: Zero published Watch full movie entries that are classified on review as trailer-only or non-film clips in a spot-check of 30 approved links after initial rollout.

## Assumptions

- Only **free, publicly embeddable** YouTube videos are in scope; paid rental/YouTube Movies storefront checkout is out of scope for v1.
- **Copyright / legitimacy**: Only official or authorized full-film uploads may be approved for public Watch full movie. Discovery suggests candidates; humans approve. Piracy-oriented mirrors must be rejected.
- Trailer discovery already exists; this feature adds a distinct full-movie watch target and playback path.
- English UI labels for admin; public CTAs may use English “Watch full movie” in v1 (Kannada-first label can follow if product copy is supplied).
- Discovery can be run as an operator script/job; scheduling on a timer is optional and not required for v1.
- Existing movie detail and admin movie edit flows are extended rather than replaced.
- YouTube remains the only full-movie host for v1 (no other streaming platforms).
