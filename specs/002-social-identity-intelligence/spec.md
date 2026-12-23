# Feature Specification: Official Social Account Discovery & Verification

**Feature Branch**: `002-social-identity-intelligence`

**Created**: 2026-09-29

**Status**: Draft

**Input**: User description: "Chitrapata — Official Social Account Discovery & Verification System (evidence-based identity verification for Kannada cinema professionals across Instagram, Facebook, YouTube, X, Threads, and Website)"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Trustworthy official social links on person pages (Priority: P1)

A visitor opens a filmmaker or actor person page and sees only social accounts that Chitrapata has independently verified as belonging to that person. Unverified search hits and fan pages never appear with an official badge.

**Why this priority**: Public trust is the product outcome; showing wrong “official” accounts damages the brand more than showing none.

**Independent Test**: Seed a person with one verified-official Instagram and one unverified search-only candidate; open the public person page; only the verified account appears with an official badge.

**Acceptance Scenarios**:

1. **Given** a person with a `VERIFIED_OFFICIAL` Instagram account, **When** a visitor opens their public profile, **Then** Instagram is listed under Official Social with an official badge and links to the profile URL.
2. **Given** a person with only `LIKELY_OFFICIAL` or weaker accounts, **When** a visitor opens their public profile, **Then** no official badge is shown (likely accounts are not presented as official unless an editor explicitly publishes them).
3. **Given** a fan or search-only candidate, **When** a visitor opens the public profile, **Then** that account is not shown as official.

---

### User Story 2 - Evidence-based verification workflow for editors (Priority: P1)

An editor reviews candidate social accounts in Admin → Social Intelligence, sees every evidence item with sources, confidence score, and status, and can approve, reject, or request further review. Discovery never auto-marks an account official without sufficient independent primary/official evidence.

**Why this priority**: Editorial control and auditable evidence are required for the core business rule: discovered ≠ official.

**Independent Test**: Create a candidate with only search + name-match evidence; status remains UNVERIFIED / not VERIFIED_OFFICIAL. Create another with official website + production-house links; after scoring (or editor approve), status can become VERIFIED_OFFICIAL with history recorded.

**Acceptance Scenarios**:

1. **Given** a candidate discovered only via search with a matching display name, **When** scoring runs, **Then** status is not `VERIFIED_OFFICIAL` and evidence includes searchable discovery as weak signals only.
2. **Given** a candidate with at least one primary/official evidence source and score at or above the verified threshold, **When** verification runs, **Then** status becomes `VERIFIED_OFFICIAL` and a verification history row is appended (never overwritten).
3. **Given** many weak signals and no primary/official evidence, **When** scoring runs, **Then** the account is not marked `VERIFIED_OFFICIAL` regardless of cumulative weak score.
4. **Given** an editor opens a candidate, **When** they view evidence, **Then** each item shows type, source, description, strength, and a link to the source when available; they can Approve, Reject, or Request Review.

---

### User Story 3 - Discovery produces candidates without asserting ownership (Priority: P1)

Operators (or scheduled jobs) run discovery for a person using name aliases (Kannada/English, alternate spellings, known films). The system creates candidate account records across supported platforms in an unverified state.

**Why this priority**: Without discovery there is nothing to verify; separation of discovery from verification is the central invariant.

**Independent Test**: Run discovery for a known person; candidates appear as UNVERIFIED with `SEARCH` (or structured-database) discovery evidence only; public page still shows no official badge until verification.

**Acceptance Scenarios**:

1. **Given** a person with English and Kannada names, **When** discovery runs, **Then** queries use those aliases and any found accounts are stored as candidates with `UNVERIFIED` status.
2. **Given** discovery finds duplicate URLs/handles for the same platform identity, **When** candidates are stored, **Then** duplicates are merged/normalized rather than creating conflicting official claims.
3. **Given** TMDB, IMDb, or Wikipedia lists a social URL, **When** it is ingested, **Then** it is treated as structured-database discovery/supporting evidence only and does not alone produce `VERIFIED_OFFICIAL`.

---

### User Story 4 - Admin Social Intelligence dashboard (Priority: P2)

Editors open a Social Identity Intelligence dashboard showing counts by verification status and queues for candidates, needs-review, conflicts, inactive accounts, history, and scoring configuration.

**Why this priority**: Scale requires triage; verification without visibility cannot be operated.

**Independent Test**: With seeded accounts in multiple statuses, dashboard totals match database counts and each section lists the expected accounts.

**Acceptance Scenarios**:

1. **Given** accounts in several statuses, **When** an editor opens Social Intelligence, **Then** they see counts for Candidates Found, Verified Official, Likely Official, Needs Review, Unverified, Rejected, and Inactive.
2. **Given** an account needs review, **When** the editor opens Needs Review, **Then** they can drill into evidence and take an action that updates status and history.

---

### User Story 5 - Account health and username change tracking (Priority: P2)

Verified and likely-official accounts are periodically rechecked. If an account disappears, becomes private in a way that breaks identity, or changes handle, status and handle history update without silent deletion.

**Why this priority**: Official badges must stay accurate over time; platforms allow username changes.

**Independent Test**: Simulate a handle change with stable platform user id → history records old/new handle, account remains the same record. Simulate disappearance → status becomes INACTIVE or NEEDS_REVIEW, record retained.

**Acceptance Scenarios**:

1. **Given** a verified account whose handle changes but platform user id is unchanged, **When** health check runs, **Then** handle history is updated and verification can be retained or downgraded per policy without creating a duplicate person link.
2. **Given** a previously verified account that no longer resolves, **When** health check runs, **Then** status moves to `INACTIVE` or `NEEDS_REVIEW` and the record is not permanently deleted.
3. **Given** two similarly named conflicting candidates for one person, **When** scoring cannot decide, **Then** both require editorial review (`NEEDS_REVIEW`) and neither is auto-published as official.

---

### User Story 6 - Claim-this-profile foundation (Priority: P3)

Architecture and data model support a future “Is this you? Claim this profile” flow where a claimant submits social URLs for review. Claims are never auto-approved merely because URLs were submitted.

**Why this priority**: Strongest long-term evidence (`PERSON_CLAIM`) needs a foundation now; full claimant UX can land later.

**Independent Test**: Create a profile claim with submitted accounts in PENDING status; confirm it does not auto-verify accounts; admin can see the claim record.

**Acceptance Scenarios**:

1. **Given** a claim submission with social URLs, **When** it is stored, **Then** status is `PENDING` (or identity-verification) and linked accounts are not automatically `VERIFIED_OFFICIAL`.
2. **Given** a claim is rejected, **When** an editor records the decision, **Then** history/reason are retained.

---

### Edge Cases

- What happens when two candidates for the same person both have medium evidence and similar scores? → Both stay `NEEDS_REVIEW`; no auto official.
- What happens when only a platform verification badge and high followers exist? → Supporting signals only; not `VERIFIED_OFFICIAL`.
- What happens when an official website link conflicts with a production-house link pointing to a different handle? → Conflict / needs review; do not auto-merge.
- What happens when a private account is discovered? → May be stored as candidate with privacy flagged; do not scrape private content; public display rules still apply.
- What happens when gallery wants images from a verified social account? → Social verification does not grant republication rights; gallery keeps separate copyright/permission fields.
- What happens when platform APIs are unavailable or rate-limited? → Discovery/health jobs degrade gracefully, retry later, and never invent accounts.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST separate discovery from verification: a discovered candidate MUST NOT be treated as official until verification criteria are met.
- **FR-002**: System MUST support platforms Instagram, Facebook, YouTube, X, Threads, and Website via a provider-style extension point so new platforms can be added without rewriting person services.
- **FR-003**: System MUST discover candidate accounts for a person using canonical and alternate names (including Kannada/English and known film/production associations where available).
- **FR-004**: System MUST normalize account URLs, deduplicate candidates, and prefer stable platform user ids when available (handles alone MUST NOT be the sole identity).
- **FR-005**: System MUST store evidence items per account with type, source class, optional source URL/name, description, strength, and timestamps; evidence MUST NOT be permanently overwritten when superseded.
- **FR-006**: System MUST score accounts using configurable evidence weights and thresholds (initial defaults: official website / person claim highest; search and fan pages lowest).
- **FR-007**: System MUST require at least one primary or official evidence source before automatic `VERIFIED_OFFICIAL`, even if a weak-signal sum is high.
- **FR-008**: System MUST NOT mark `VERIFIED_OFFICIAL` solely because of name match, photo match, follower count, platform badge, search rank, or TMDB/IMDb/Wikipedia alone.
- **FR-009**: System MUST preserve verification history (previous/new status and score, reason, optional reviewer) for every status change.
- **FR-010**: System MUST track handle changes over time when a stable platform identity is known.
- **FR-011**: System MUST periodically recheck verified/likely accounts for existence, identity drift, and compromise signals per status-based intervals.
- **FR-012**: Public person APIs and pages MUST expose only appropriate public fields for accounts eligible for public display; internal evidence, claimant PII, and sensitive verification detail MUST NOT be exposed publicly.
- **FR-013**: Editors MUST be able to list, inspect, verify, reject, request review, attach evidence, and trigger discovery/reverify for people and accounts via admin interfaces.
- **FR-014**: System MUST provide an admin Social Intelligence overview with status counts and review queues.
- **FR-015**: System MUST prepare claim-profile data structures and statuses without auto-approving claims from submitted URLs alone.
- **FR-016**: System MUST reuse existing person, source, evidence, entity-resolution, admin, and intelligence-job patterns where present; MUST NOT collect passwords, private messages, or private post content.
- **FR-017**: All external platform access MUST respect applicable terms, authentication requirements, rate limits, and robots/API restrictions; MUST NOT bypass CAPTCHA, anti-bot, or scrape private accounts.
- **FR-018**: AI MAY assist matching and comparison but MUST NOT invent evidence; AI recommendations MUST cite evidence used and default ambiguous cases to needs review.
- **FR-019**: Gallery copyright and permission MUST remain independent of social-account verification.
- **FR-020**: Automated tests MUST cover verified-official happy path, search-only, fan page, conflicts, handle change, disappearance, and weak-evidence-without-primary cases.

### Key Entities

- **Person**: Existing cinema professional; discovery target and public profile owner.
- **Person Social Account**: A candidate or verified account on a supported platform, with handle/URL, optional platform user id, type, verification status, confidence, public metadata, and activity flags.
- **Social Account Evidence**: An auditable signal linking an account to a person (website link, production house, movie account, identity/bio/filmography match, search discovery, etc.).
- **Verification History**: Append-only record of status/score changes and reasons.
- **Handle History**: Append-only record of username changes for a stable account identity.
- **Social Verification Config**: Configurable weights and thresholds for scoring.
- **Profile Claim**: Future claim-this-profile submission linking a claimant to a person and submitted accounts.
- **Source**: Existing registry entry classifying reliability and whether a source is official/primary.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For accounts with official-website (or equivalent primary) plus independent corroboration meeting thresholds, the system reaches `VERIFIED_OFFICIAL` without requiring inventing data.
- **SC-002**: 100% of search-only or fan-page-only candidates remain non-official in automated verification runs (zero false official promotions in the defined test suite).
- **SC-003**: Visitors can open a person profile and, when official accounts exist, see them with correct platform labels and official badge only for verified-official within one page load of normal browsing.
- **SC-004**: Editors can complete a single candidate review (view evidence → approve or reject) without leaving the Social Intelligence admin flow.
- **SC-005**: Every automatic or manual verification decision leaves a durable history entry that can explain prior status.
- **SC-006**: After a simulated username change with stable platform id, the same account record remains linked to the person and handle history contains the old and new handles.
- **SC-007**: After a simulated account disappearance, the account is marked inactive or needs review and remains queryable in admin (not silently deleted).
- **SC-008**: Public API responses for social accounts never include evidence payloads, claim PII, or internal scoring debug fields.

## Assumptions

- Existing Person, Source, Evidence, EntityAlias, IntelligenceConfig, Admin, and in-process intelligence job patterns are extended rather than replaced; BullMQ/Redis may be introduced if operationally required, otherwise jobs follow the current AgentRun / scheduler style with named social job types.
- Flat Person URL columns (`instagramUrl`, `twitterUrl`, etc.) may remain for compatibility but verified multi-platform truth lives on Person Social Account records.
- Claim-this-profile public UX is foundation-only in this feature (model + admin visibility); full identity-proofing of claimants can ship later.
- “Publish LIKELY_OFFICIAL publicly” requires explicit editorial approval; default public official badge is only `VERIFIED_OFFICIAL`.
- Providers use official APIs, Wikidata/structured databases, permitted public metadata, and configured search where keys exist; unavailable providers skip gracefully.
- Initial scoring weights/thresholds match the product brief and live in configuration editable by admins.
- Gallery permission model is out of scope beyond documenting the separation invariant.
