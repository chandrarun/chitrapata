# Feature Specification: Intelligence Center Ops

**Feature Branch**: `012-intelligence-center-ops`

**Created**: 2026-10-11

**Status**: Implemented

**Input**: User description: "Create a new spec and implement the Intelligence Center plan: keep agents that feed public cinema surfaces; restructure the Center into Daily ops / Catalogue / Adjacent lanes; align agent movie creates behind pending review; demote YouTube URL scraper; surface news-agent status and pending queues; wire or clarify social discovery; quarantine dead frontend AI job stubs; document scheduler priorities. Phase D (gallery/buzz agents, deep theatre scrape) is out of scope."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Morning ops lane (Priority: P1)

An operator opens the Intelligence Center and immediately sees a **Daily ops** lane: News Agent controls with live run/lock status, Daily release & theatre run, and clear counts/links for pending catalogue movies and Needs Review proposals—so they can run news, then clear review queues without hunting the page.

**Why this priority**: News + pending review is the live production path for homepage and `/news` and for safely publishing agent-discovered films.

**Independent Test**: Open `/admin/intelligence`; verify Daily ops section shows news status, run controls, pending-movie count linking to Admin Pending review, and Needs Review (with approve-all) without scrolling past unrelated agents first.

**Acceptance Scenarios**:

1. **Given** an admin on Intelligence Center, **When** the page loads, **Then** the first operational lane is Daily ops (News, Daily release/theatre, review queues)—not a flat list of every agent.
2. **Given** the News Agent is running or last-run failed/succeeded, **When** the operator views Daily ops, **Then** they see whether a run is in progress (lock), last status, and next/last timing when available.
3. **Given** pending catalogue movies and/or pending AI updates exist, **When** the operator views Daily ops, **Then** they see counts and can navigate to Admin Pending review and act on Needs Review (including Approve all when items exist).

---

### User Story 2 - Catalogue lane with one primary full-movie path (Priority: P1)

An operator uses a **Catalogue** lane for monthly film discovery, Full Movie Agent (primary YouTube path), sources/run history, while the YouTube URL Scraper is clearly marked Advanced/secondary so it does not compete with the primary path.

**Why this priority**: Catalogue growth and Watch links must stay operable without confusing duplicate tooling.

**Independent Test**: Open Intelligence Center Catalogue lane; run/preview Full Movie Agent; confirm scraper is collapsed or labeled Advanced; monthly run and history remain reachable.

**Acceptance Scenarios**:

1. **Given** Catalogue lane, **When** viewed, **Then** Monthly run and Full Movie Agent are primary controls.
2. **Given** YouTube URL Scraper, **When** viewed, **Then** it is under Advanced (collapsed by default) with copy stating Full Movie Agent is the primary path.
3. **Given** monthly/dashboard history, **When** the operator needs audit, **Then** run history / latest report remain available in Catalogue (or clearly linked from it).

---

### User Story 3 - Adjacent products stay satellite (Priority: P2)

An operator reaches Filmmaking Tutorials and Social Identity as **Adjacent** links/status—not as equal-weight peers burying news/catalogue ops. Social discovery for a person can be triggered from Social admin when reviewing a person/account.

**Why this priority**: Filmmaking and social matter but must not crowd the cinema ops morning workflow.

**Independent Test**: Confirm Adjacent section links to filmmaking admin/agent and social; from Social detail, trigger person discovery successfully (or see a clear error).

**Acceptance Scenarios**:

1. **Given** Intelligence Center, **When** viewing Adjacent, **Then** Filmmaking and Social are links (and optional one-line status), not full duplicate control panels competing with Daily ops.
2. **Given** a person on Social Intelligence, **When** the operator chooses Discover accounts, **Then** discovery runs for that person and the review queue can refresh with new candidates.

---

### User Story 4 - Safe publish gate for all agent-created movies (Priority: P1)

Whenever an intelligence agent creates a new movie (monthly, daily, news catalogue), the title enters **pending review** and stays off public catalogue/search until an admin approves—matching the news catalogue gate.

**Why this priority**: Public catalogue trust; prior asymmetry (some creates defaulting public) is unacceptable for a cinema destination.

**Independent Test**: Trigger or simulate daily (and confirm monthly/news) create paths; new movies have pending publication; public list/search omit them until approve.

**Acceptance Scenarios**:

1. **Given** a daily or monthly agent creates a new movie, **When** creation completes, **Then** publication status is pending review (not public).
2. **Given** a pending agent-created movie, **When** an unauthenticated visitor uses public movies or search, **Then** that title does not appear until approved.
3. **Given** admin Approve (or Approve all) on Pending review, **When** completed, **Then** the movie becomes publicly listed.

---

### User Story 5 - Quarantine misleading stub agents (Priority: P3)

Developers and operators are not misled by frontend “AI job registry” stubs that are not the real Intelligence runners.

**Why this priority**: Prevents wrong mental model and wasted work; low user-facing urgency.

**Independent Test**: Open the frontend AI jobs/architecture docs or registry; confirm stubs are marked disabled/not production and real agents are documented as the intelligence package/admin Center.

**Acceptance Scenarios**:

1. **Given** the frontend job registry, **When** inspected, **Then** stub jobs are disabled (or clearly non-production) and documentation points to the real Intelligence Center agents.

---

### Edge Cases

- News agent lock held: Daily ops shows running state and does not imply a second concurrent run succeeded.
- Zero pending movies / zero Needs Review: counts show zero; Approve all is hidden or no-op.
- Scraper Advanced section expanded but Python/Playwright missing: failure message stays local to Advanced; Full Movie Agent unaffected.
- Social discovery for unknown person id: clear failure; queue unchanged.
- Existing PUBLIC movies: enrichment must not force them back to pending review (existing catalogue rule preserved).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Intelligence Center MUST present three lanes: Daily ops, Catalogue, Adjacent (labels may be editorial but grouping MUST match these roles).
- **FR-002**: Daily ops MUST include News Agent run controls, Daily release & theatre run, news-agent live status (running/lock, last status, timing when available), pending-movie count with navigation to Admin Pending review, and Needs Review queue actions (including bulk approve when items exist).
- **FR-003**: Catalogue MUST include Monthly film intelligence run, Full Movie Agent as the primary full-movie discovery control, and access to sources and/or run history.
- **FR-004**: YouTube URL Scraper MUST be Advanced/secondary (collapsed by default) and MUST state that Full Movie Agent is the primary path.
- **FR-005**: Adjacent MUST link to Filmmaking admin/agent and Social Intelligence without requiring those full UIs to dominate the Center.
- **FR-006**: Social admin MUST expose a Discover accounts action for a selected person that invokes existing person discovery.
- **FR-007**: All intelligence agent **new movie creates** (monthly, daily, news catalogue) MUST set publication to pending review; public catalogue and public search MUST continue to exclude pending/rejected.
- **FR-008**: Frontend AI job registry stubs MUST be quarantined (disabled and/or documented as non-production); real ops agents remain those surfaced by Intelligence Center / `@chitrapata/intelligence`.
- **FR-009**: Catalogue backfill and pending-title audit MUST remain admin API/CLI-only (not primary Center buttons) in this feature.
- **FR-010**: Scheduler priority guidance MUST be documented for operators: News + Daily as primary scheduled; Monthly slower cadence; Full Movie and Filmmaking manual or infrequent—without requiring a new scheduler product.

### Key Entities

- **Intelligence Center lane**: Operator-facing grouping of controls (Daily ops / Catalogue / Adjacent).
- **News Agent status**: Whether a run is active, last outcome, schedule timing, config health.
- **Pending catalogue movie**: Agent-created movie awaiting publication approval.
- **Needs Review proposal**: Field-level AI update awaiting approve/reject.
- **Full-movie candidate**: Pending video link awaiting movie-edit approval (unchanged product rule).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An operator can locate News run, pending-movie review entry point, and Needs Review within the first viewport/lane without opening Advanced tools.
- **SC-002**: 100% of newly agent-created movies from monthly, daily, and news catalogue paths start in pending review (verified by spot-check or automated test).
- **SC-003**: Full Movie Agent remains one click away in Catalogue; scraper requires an explicit Advanced expand before use.
- **SC-004**: Social person discovery is triggerable from Social admin UI (not API-only).
- **SC-005**: Stub frontend job registry cannot be mistaken for enabled production agents (all stubs disabled or documented non-production).

## Assumptions

- Operators are authenticated admins using existing admin auth.
- News Agent, monthly, daily, full-movie, filmmaking, and social backends already exist; this feature reorganizes and hardens ops UX/gates rather than inventing new agent products.
- Monthly runner already creates pending-review movies; daily runner is the main create-path gap to close (default schema PUBLIC when omitted).
- Phase D ideas (gallery/buzz agents, deep theatre booking scrape) are out of scope.
- No new Spec Kit feature is required for scraper removal—demote in UI only; API may remain for ops.
- Approve-all for pending movies and AI updates already exists from prior work and remains part of Daily ops.
