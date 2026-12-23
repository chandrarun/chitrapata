# Feature Specification: YouTube URL Scraper with Movie Verification

**Feature Branch**: `006-youtube-url-scraper`

**Created**: 2026-10-03

**Status**: Draft

**Input**: User description: "Write a python script to scrape YouTube URL for the movies and get the URL and update in the system. Scrape movie details to verify correct movie url we are scraping"

## Clarifications

### Session 2026-10-03

- Q: How should the operator script find YouTube movie links for each catalogue film? → A: Automate a real browser: open YouTube search, scrape results/page details, select best full-movie URL
- Q: Should the automated browser run visibly on screen or headless in the background during a scrape run? → A: Headless by default; optional flag to show the browser for debugging
- Q: What search text should the browser type into YouTube for each catalogue film? → A: Film title + year when known + “Kannada” + “full movie”
- Q: When YouTube shows a CAPTCHA, consent wall, or other block that stops scraping, what should the script do? → A: Skip the blocked film, log it, continue with remaining films
- Q: After search results appear, how deeply should the script scrape before verifying a candidate URL? → A: Search results first; open watch pages only for the top few promising candidates
- Q: When an admin clicks Run on the Intelligence Center YouTube scraper, must they enter a catalogue year so only films from that year are scraped? → A: Year is required for Intelligence kickstart; only that year’s eligible films are scraped (missing-only by default)
- Q: While the year kickstart is running, what should the Intelligence Center show so the admin knows which movie is being scraped? → A: Current movie title + progress (e.g. 3 of 40) + short recent outcomes list
- Q: When an admin clicks Run for a year kickstart (not Preview), should verified full-movie URLs be written to the catalogue immediately as pending candidates? → A: Run applies: write PENDING for verified matches; optional Preview/dry-run toggle
- Q: For a year kickstart, should the scraper process every eligible film from that year, or still stop at an optional limit? → A: All eligible for that year by default; optional limit to cap the batch
- Q: Should an admin be able to stop a year kickstart while it is still scraping movies? → A: Stop after the current film; keep already-written PENDING rows

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Discover and verify YouTube movie URLs (Priority: P1)

An operator runs a catalogue-driven discovery script for films that still need a full-movie watch link. For each film, the script **opens YouTube in a real browser**, **searches using the film title (plus year when known, plus “Kannada” and “full movie”)**, scrapes candidate result/page details (title, channel, duration signals, description cues), and **compares those details to the catalogue movie** (title, year, language/Kannada context) so only plausible matches are kept.

**Why this priority**: Wrong YouTube links (trailers, other languages, different films with similar titles) would damage trust; verification against movie details is the core of this request.

**Independent Test**: Run the script for a small set of known films that have legitimate full movies on YouTube; confirm accepted candidates match the correct title/year and rejected candidates include obvious trailers or wrong titles; dry-run shows decisions without updating the catalogue.

**Acceptance Scenarios**:

1. **Given** a catalogue film lacks an approved full-movie link, **When** the script runs for that film, **Then** it opens YouTube in a browser, searches using the film title (plus year when known, plus “Kannada” and “full movie”), and scrapes candidate video details for verification.
2. **Given** a candidate’s scraped details strongly match the catalogue movie (title/year/Kannada full-movie signals), **When** verification passes, **Then** the script records that YouTube URL as a verified candidate for that film.
3. **Given** search results are available, **When** the script evaluates candidates, **Then** it uses search-card details first and opens watch pages only for the top few promising matches needing stronger checks.
3. **Given** a candidate looks like a trailer, song, review, short clip, or a different film, **When** verification runs, **Then** the script rejects it and does not treat it as the film’s full-movie URL.
4. **Given** the operator runs in dry-run mode, **When** the script finishes, **Then** it reports accept/reject decisions without changing live catalogue watch links.

---

### User Story 2 - Update the system with verified URLs (Priority: P1)

After verification succeeds, the script **updates the system** so each accepted YouTube URL is stored against the correct movie for later public Watch use—without publishing unchecked links to visitors.

**Why this priority**: Discovery without catalogue update does not fulfill “get the URL and update in the system.”

**Independent Test**: Apply the script for one verified match; confirm the movie’s full-movie candidate is updated in the catalogue; confirm the public Watch full movie control stays hidden until an operator approves (same safety gate as existing full-movie workflow).

**Acceptance Scenarios**:

1. **Given** a candidate passed movie-detail verification, **When** the script applies updates, **Then** the YouTube URL is associated with that catalogue movie as a reviewable full-movie candidate.
2. **Given** a newly stored candidate is not yet approved, **When** a visitor opens the public movie page, **Then** Watch full movie is still not shown.
3. **Given** an operator later approves the candidate in admin, **When** visitors open that movie page, **Then** Watch full movie uses the verified YouTube URL.
4. **Given** a film already has an approved full-movie link, **When** the script runs in default missing-only mode, **Then** that film is skipped and the approved link is left unchanged.

---

### User Story 3 - Operator controls and run report (Priority: P2)

Operators can limit how many films are processed, optionally filter by year, preview without writes, choose whether the automated browser is headless or visible for debugging, and receive a clear report of verified updates, rejected candidates, skips, and failures.

**Why this priority**: Safe rollouts and auditability matter when scraping/verifying at catalogue scale.

**Independent Test**: Dry-run five films and inspect the report for verify pass/fail reasons; apply with a year filter and confirm only that year was processed.

**Acceptance Scenarios**:

1. **Given** dry-run is selected, **When** the script completes, **Then** the report lists candidates and verification outcomes with zero catalogue writes.
2. **Given** a batch limit and optional year are set, **When** the script runs, **Then** it processes at most that many eligible films in scope.
3. **Given** a run finishes, **When** the operator opens the report, **Then** they can see counts for verified updates, rejected matches, skipped films, and errors.
4. **Given** the operator enables the visible-browser debug option, **When** the script runs, **Then** the automated browser window is shown; otherwise runs are headless by default.

---

### User Story 4 - Intelligence Center year kickstart with live progress (Priority: P1)

An admin in Intelligence Center chooses a **catalogue year** and clicks Run. The system loads eligible films for that year from the database, runs the YouTube URL scraper for **those films only**, stores a full-movie-length YouTube URL when verification finds one (otherwise skips), and the UI shows the **current movie title**, **batch progress** (n of N), and a **short recent-outcomes list**.

**Why this priority**: Operators need a year-scoped admin kickstart with visibility into in-progress work, not a fire-and-forget job with only an end summary.

**Independent Test**: Enter a year with several missing full-movie links; click Run; confirm UI shows the current film title while running; confirm only that year’s films are processed; films without a qualifying full-movie URL are skipped.

**Acceptance Scenarios**:

1. **Given** an admin has not entered a year, **When** they try to kickstart the YouTube scraper, **Then** the run does not start and the UI requires a year.
2. **Given** a year is set, **When** the admin clicks Run, **Then** the system fetches eligible catalogue films for that year only and invokes the scraper for that set (all eligible unless an optional limit is set).
3. **Given** a scrape run is in progress, **When** the admin views the Intelligence Center panel, **Then** they can see the current movie title, progress through the year batch (e.g. 3 of 40), and a short list of recent outcomes (verified / skipped / blocked).
4. **Given** a film has no qualifying full-movie-length YouTube match, **When** that film is processed, **Then** it is skipped and the run continues to the next film.
5. **Given** Preview/dry-run is off and a candidate verifies, **When** that film finishes, **Then** a PENDING full-movie candidate is written; public Watch stays hidden until admin approve.
6. **Given** Preview/dry-run is on, **When** the year kickstart finishes, **Then** outcomes appear in the live UI/report with zero catalogue writes.
7. **Given** a year kickstart is running, **When** the admin clicks Stop, **Then** the current film may finish, no further films start, and any PENDING rows already written in this run remain.

---

### Edge Cases

- No YouTube candidate found → film unchanged; counted as no-match.
- Multiple candidates → prefer the best verified match; do not auto-publish ambiguous sets.
- Scraped details unavailable or blocked → skip that candidate safely; do not invent a match.
- Title collision (same/similar name, different year or industry) → year/language/Kannada signals must prevent easy false accept.
- Previously rejected URL for the same movie → do not re-promote without deliberate re-review.
- Quota, rate limits, or network failures mid-run → stop or skip remaining films gracefully; no corrupt approved public links.
- CAPTCHA, consent wall, or other YouTube block on a film → skip that film, log the block in the report, continue with the next film; do not invent a match.
- Admin Stop during Intelligence year kickstart → finish current film if in progress, do not start further films; keep PENDING rows already written; do not roll back.
- Trailer labeled “full movie” in the title → duration and detail checks must still reject when clearly not feature-length.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The product MUST provide an operator-runnable discovery script that finds YouTube URLs for catalogue movies that need a full-movie watch link by **automating a real browser** that opens YouTube, searches for each film, and scrapes search/result data to obtain candidate movie URLs.
- **FR-001a**: For each film, the browser search query MUST include the catalogue **film title**, the **year when known**, and the phrases **“Kannada”** and **“full movie”**.
- **FR-002**: For each candidate URL, the script MUST obtain video page details from the browser session (at minimum title; channel and duration when available) suitable for matching against the catalogue film.
- **FR-002a**: The script MUST scrape the YouTube **search results** first, then open **watch pages only for the top few promising candidates** that need stronger title/duration/description checks before verification.
- **FR-003**: The script MUST verify a candidate against catalogue movie details (title match, year when known, Kannada/full-movie signals) before treating it as a correct URL for that film.
- **FR-004**: The script MUST reject candidates that fail verification (wrong film, trailer/teaser/song/short/review-like content, or insufficient match confidence).
- **FR-005**: When verification passes and apply mode is on, the script MUST update the system so the verified YouTube URL is stored on the correct movie record as a full-movie candidate.
- **FR-006**: Newly stored candidates MUST NOT become publicly watchable until an operator approves them (consistent with the existing full-movie review gate).
- **FR-007**: Default runs MUST prefer films missing an approved full-movie link and MUST NOT overwrite an existing approved full-movie link in that mode.
- **FR-008**: Operators MUST be able to dry-run (no writes), set a batch limit, and optionally scope by year.
- **FR-009**: Each run MUST produce a report of verified updates, rejected candidates (with brief reason where practical), skips, and failures.
- **FR-010**: The script MUST fail safely on blocked pages, missing details, or interrupted runs without leaving inconsistent public watch state.
- **FR-010a**: When a CAPTCHA, consent wall, or other block prevents scraping for a film, the script MUST skip that film, record the block in the run report, and continue with remaining films (MUST NOT invent a match or leave public watch state inconsistent).
- **FR-011**: Browser automation MUST run **headless by default**; operators MUST be able to opt into a **visible browser** mode for debugging search/scrape behavior.
- **FR-012**: Intelligence Center YouTube scraper kickstart MUST **require a catalogue year**; the run MUST load eligible films for that year from the database and scrape **only those films**. By default the run MUST include **all eligible** films for that year; an **optional limit** MAY cap the batch.
- **FR-013**: During an Intelligence Center scraper run, the admin UI MUST show the **current movie title**, **batch progress** (e.g. “3 of 40”), and a **short recent-outcomes list** (verified / skipped / blocked) updating while the run proceeds.
- **FR-014**: If no qualifying full-movie-length YouTube URL is found for a film, the run MUST **skip** that film and continue (no invented URL).
- **FR-015**: Intelligence Center **Run** (non-preview) MUST write verified matches as **PENDING** full-movie candidates; **Preview/dry-run** MUST perform discover+verify with zero writes. Public Watch MUST remain gated until admin approval.
- **FR-016**: Intelligence Center MUST provide a **Stop** control for an in-progress year kickstart that prevents further films after the current one completes and MUST **retain** any PENDING candidates already written in that run (no rollback).

### Key Entities

- **Catalogue movie**: Existing film record used as the source of truth for title/year/language context during verification.
- **YouTube candidate**: A discovered video URL plus scraped/extracted details used for verification.
- **Verification result**: Pass/fail outcome linking a candidate to a movie, with enough reason for the run report.
- **Current scrape (UI)**: Live indicator of current catalogue film title, position in the year batch (n of N), and recent per-film outcomes during an Intelligence Center kickstart.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For a pilot of at least 20 catalogue films with known correct full movies on YouTube, the script verifies and records the correct film’s URL for at least 70% of those titles in one apply run (missing-only).
- **SC-002**: In a sample of 50 auto-accepted candidates reviewed by an operator, fewer than 10% are obvious wrong films or trailer/song clips.
- **SC-003**: 100% of script-written candidates remain hidden from public Watch full movie until operator approval.
- **SC-004**: Operators can complete a dry-run for 10 films and understand verification pass/fail from the report in under 5 minutes without changing live data.
- **SC-005**: Re-running missing-only mode does not create duplicate pending candidates for the same movie + same YouTube URL already pending or rejected.
- **SC-006**: After operator approval of a verified candidate, visitors see Watch full movie for that film within one normal page refresh.
- **SC-007**: From Intelligence Center, a kickstart without a year cannot start; with a year set, 100% of films processed in that run belong to the selected year.
- **SC-008**: While a year kickstart is running, an admin can identify the current film and approximate batch progress (e.g. n of N) from the UI without waiting for the final report.
- **SC-009**: After Stop, no additional films beyond the current in-flight film are scraped, and previously written PENDING candidates from that run remain available for admin review.

## Assumptions

- Delivery vehicle is an **operator Python script** (as requested), runnable by maintainers alongside the existing Chitrapata catalogue; public visitors never run it.
- Target catalogue is Kannada cinema titles already in the system.
- **Primary discovery method is browser automation**: open YouTube, search the catalogue film, scrape visible search/result (and when needed video-page) details to obtain the movie URL—not API-only or non-browser metadata tools as the primary path.
- Browser runs are **headless by default**; a visible-browser option exists for operator debugging (CAPTCHA inspection, wrong-search diagnosis).
- Default YouTube search query shape: `{title} {year?} Kannada full movie` (omit year when unknown).
- Scrape depth: search results first; open watch pages only for a small set of top promising candidates (not every result).
- “Scrape movie details” means collecting **YouTube video metadata/details from the browser session** for the candidate and comparing them to **catalogue movie fields**—not inventing new synopsis/cast from arbitrary sites unless already available in-catalogue.
- Prefer public YouTube search/watch pages without requiring the operator to log in; avoid login-walled or private content; human approval remains required before public watch.
- Updates write **reviewable full-movie candidates** (pending), reusing the existing approve/reject and Watch full movie product behavior from prior full-movie features.
- Default mode is missing-only; bulk replacement of already approved links is out of scope unless explicitly requested later.
- This feature complements (does not replace) the existing Full Movie Agent / admin paste path; operators may use either discovery path.
- **Intelligence Center kickstart requires a year**; it loads eligible films for that year from the database and runs the operator scraper for that set only (CLI may still accept optional year for non-UI runs).
- Year kickstart processes **all eligible** films for that year by default; an optional limit can shorten the run.
- Default Intelligence mode remains missing-only for that year; films without a qualifying full-movie-length match are skipped.
- Intelligence **Run** writes PENDING; **Preview** is dry-run with no writes.
- Intelligence Center live progress shows current title, n of N, and a short recent-outcomes strip until the run finishes.
- Stop on year kickstart: after current film; keep PENDING already written; no rollback.
