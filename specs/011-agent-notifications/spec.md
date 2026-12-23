# Feature Specification: Agent Catalogue Update Notifications

**Feature Branch**: `011-agent-notifications`

**Created**: 2026-10-09

**Status**: Draft

**Input**: User description: "C2A — Implement Notifications for Automated Movie Catalogue Updates — toolbar bell, agent-emitted categories for movie catalogue and important cinema news, durable notification records with deduplication and per-audience read state, APIs to list/mark read, polished frontend popover/page, light refresh while app is active; no separate app, no extra agent scheduler, no email/SMS/push unless already present."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See new catalogue updates from the toolbar (Priority: P1)

A signed-in admin opens Chitrapata and notices a notification bell next to search. When the News / catalogue agents have successfully saved meaningful movie or news updates (and, for new movies, when those movies become publicly listed), an unread badge appears for that admin. Opening the bell shows recent updates with clear titles, short messages, times, categories, and source attribution. Selecting an item opens the related movie, person, news article, or event and marks that notification as read for that admin.

**Why this priority**: This is the primary operator-facing value—monitoring automated catalogue progress without digging through agent logs alone.

**Independent Test**: While signed in as an admin with at least one unread notification, open the site, confirm badge and list, open one item, confirm navigation and unread count decrease; while signed out, confirm notifications are not available.

**Acceptance Scenarios**:

1. **Given** an authenticated admin with unread notifications, **When** the toolbar loads, **Then** a bell beside search shows an unread badge (numeric up to 99, then `99+`) and an accessible name/tooltip.
2. **Given** the admin’s unread count is zero, **When** the toolbar loads, **Then** the bell is visible but the badge is hidden.
3. **Given** the notification panel is open, **When** the admin activates a notification with a valid linked entity, **Then** they reach that entity’s detail view and that notification becomes read for them.
4. **Given** no notifications exist, **When** the admin opens the panel, **Then** they see a clear empty state (not fake sample items).
5. **Given** a visitor is not signed in as an admin, **When** they use the public site, **Then** they do not receive the admin notification feed (bell may be hidden or inactive per product convention, but APIs MUST reject unauthenticated access).

---

### User Story 2 - Agents emit notifications only for meaningful persisted changes (Priority: P1)

When the existing News Intelligence / catalogue enrichment run finishes creating or updating catalogue and news records, it creates notifications only for configured meaningful outcomes that actually persisted—such as a new movie, meaningful detail updates, cast/crew changes, release-date changes, new poster/teaser/trailer, theatrical or OTT release updates, or important cinema news—never for discovery-only, rejected claims, duplicates, failed writes, or unchanged data.

**Why this priority**: Without trustworthy emission rules, the toolbar becomes noise or false confidence.

**Independent Test**: Run (or simulate) agent outcomes for create, meaningful update, no-change, failed write, and duplicate source; assert notification counts and categories match the rules.

**Acceptance Scenarios**:

1. **Given** a movie becomes publicly listed (e.g. approved after pending review), **When** that publication transition succeeds, **Then** exactly one `NEW_MOVIE` notification exists for that movie for admins (not on the earlier pending create).
2. **Given** meaningful evidenced details are successfully saved on an existing movie, **When** the run finishes, **Then** a single appropriate update notification is created (or related changes in the same run are grouped), not one per trivial field.
3. **Given** a source is discovered but rejected, duplicated, or leaves the record unchanged, **When** the run finishes, **Then** no notification is created for that item.
4. **Given** a catalogue write fails, **When** the run continues, **Then** no notification is created for that failed write.
5. **Given** the same meaningful change is processed again (retry or concurrent run), **When** notification creation runs, **Then** deduplication prevents a second identical notification.

---

### User Story 3 - Manage read state and stay current (Priority: P2)

The viewer can mark one notification or all visible notifications as read. While the app is open, the unread badge and recent list stay reasonably current without a full page reload, using the lightest refresh approach already suitable for the product. Closing or leaving the view stops unnecessary refresh work.

**Why this priority**: Read management and freshness make the feature usable day-to-day after the MVP bell and emission path exist.

**Independent Test**: Mark one and mark-all-as-read; confirm unread count; leave the page and confirm refresh work stops; return/focus and confirm an update after a new notification exists.

**Acceptance Scenarios**:

1. **Given** several unread notifications, **When** the user marks one as read, **Then** only that item’s unread state changes and the badge decreases accordingly.
2. **Given** unread notifications in the user’s accessible set, **When** they choose “Mark all as read,” **Then** all notifications in that set become read and the badge clears.
3. **Given** the app is open and a new authorized notification appears, **When** the configured refresh window elapses or the window regains focus, **Then** the badge updates without a full page reload.
4. **Given** the notification UI unmounts, **When** refresh was active, **Then** polling or equivalent listeners are cleaned up (no duplicate loops).

---

### User Story 4 - Operators can trust run summaries (Priority: P3)

An authorized operator reviewing agent run history sees notification-related counts in the run summary (created / skipped / failed-to-emit) so they can verify that emission behaved correctly without reading raw logs alone.

**Why this priority**: Operational confidence; depends on emission existing first.

**Independent Test**: After a mutating run that should emit notifications, open the existing admin run-status/history surface and confirm notification counts are present and consistent with created notifications.

**Acceptance Scenarios**:

1. **Given** a completed agent run that created notifications, **When** an authorized operator views that run’s summary, **Then** notification create (and relevant skip/fail) counts are visible.
2. **Given** notification creation fails after a successful entity write, **When** the run finishes, **Then** the entity change remains saved, the failure is recoverable/idempotent on retry, and the web app continues serving other traffic.

---

### Edge Cases

- Unread count above 99 shows `99+`; badge hidden at zero.
- Notification points at a missing or non-public entity: show the item but handle click-through safely (no crash; clear unavailable state).
- Concurrent agent runs / retries: deterministic deduplication key prevents duplicates.
- Entity write succeeds, notification write fails: change is kept; notification is retried/idempotent later; agent and API stay up.
- Reported vs confirmed information: verification labeling must not imply stronger certainty than evidence supports.
- Unauthorized clients cannot read or mutate another audience member’s private read state; client-supplied user identity is never trusted for authorization.
- Insignificant metadata corrections do not notify.
- Related changes to the same movie in one run are grouped when appropriate.
- No email, SMS, or mobile push unless the product already supports them (out of scope for this feature).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The main application toolbar MUST show a notification control immediately beside the existing search control, reusing current iconography, spacing, theme, and responsive patterns without redesigning unrelated toolbar elements.
- **FR-002**: The notification control MUST expose an accessible name and tooltip, support keyboard use, and work on mobile layouts consistent with the existing header.
- **FR-003**: The control MUST show an unread badge when the accessible unread count is greater than zero; display the count up to 99 and `99+` beyond that; hide the badge when the count is zero.
- **FR-004**: Activating the control MUST open an accessible notification popover and/or dedicated notifications view consistent with existing navigation patterns.
- **FR-005**: The system MUST create notifications only after a successful, meaningful persisted catalogue or news change from the existing automated agent flow—not for discovery alone, rejected claims, duplicates, failed writes, or unchanged records.
- **FR-006**: The system MUST support at least these notification categories when the corresponding meaningful change occurs: `NEW_MOVIE`, `MOVIE_DETAILS_UPDATED`, `CAST_CREW_UPDATED`, `RELEASE_DATE_UPDATED`, `TRAILER_POSTER_RELEASED`, `THEATRICAL_RELEASE_UPDATED`, `OTT_RELEASE_UPDATED`, `IMPORTANT_CINEMA_NEWS`.
- **FR-007**: The system MUST avoid multiple notifications for the same underlying change and MUST apply deterministic deduplication so concurrent runs and retries do not create duplicates.
- **FR-008**: When multiple related meaningful changes for the same movie occur in one agent run, the system SHOULD group them into a single coherent notification when that improves clarity without hiding distinct high-impact events (e.g., a brand-new movie vs a later release-date change may remain distinct).
- **FR-009**: Notifications MUST associate with the saved entity (movie, person, news, or event), include title, message, category/type, creation time, optional source name/URL, verification status appropriate to the evidence, and enough metadata for UI thumbnails and deep links.
- **FR-010**: Notification storage MUST store each catalogue/news event once (not duplicated per admin) and maintain **per-admin read state** separately. One admin’s read/unread status MUST NOT be visible or mutable by another admin except through normal authorization of their own state.
- **FR-011**: Notification audience is **signed-in admins only**. The toolbar bell, list, unread count, and mark-read actions MUST require an authenticated admin session. Anonymous visitors MUST NOT receive or list these notifications.
- **FR-012**: `NEW_MOVIE` MUST be emitted only when a movie **becomes publicly listed** (e.g. approved / publication status public)—not when an agent first creates a pending-review record. Pending creates MAY still appear in admin catalogue tools, but MUST NOT create a `NEW_MOVIE` notification until public.
- **FR-013**: Authorization for listing, unread counts, mark-read, mark-all-read, and optional delete MUST use server-side admin session/identity rules; clients MUST NOT supply a trusted user id to impersonate another admin.
- **FR-014**: Authorized viewers MUST be able to retrieve a paginated list of notifications newest-first, retrieve an unread count, mark one notification read, and mark all accessible notifications read.
- **FR-015**: Optional delete of a notification (or of a viewer’s association with it) MAY be provided only if consistent with existing product delete patterns; if omitted, mark-read remains sufficient for v1.
- **FR-016**: The notification UI MUST show unread/read visual states, category, concise message, relative or absolute timestamp, source attribution when available, verification labels when relevant, and a poster/thumbnail when a valid image already exists for the entity.
- **FR-017**: The UI MUST provide loading, pagination, error, and empty states, and a “Mark all as read” action; production MUST NOT ship fake sample notifications.
- **FR-018**: While the application is active, unread count and recent notifications MUST refresh without a full page reload using the lightest compatible approach (existing real-time channel if present; otherwise polling on a modest interval plus refresh on window focus). Refresh MUST be cleaned up on unmount and MUST NOT spawn duplicate loops.
- **FR-019**: Agent scheduling MUST remain the existing configured interval (currently ~10 minutes). This feature MUST NOT introduce a second agent scheduler.
- **FR-020**: Notification emission failures MUST NOT crash the web server or stop unrelated source processing; after a successful entity write, failed notification creation MUST be recoverable and idempotent.
- **FR-021**: Agent run summaries/logs MUST include notification-related counts (e.g., created, skipped as duplicate, emission failures) for operator visibility via existing admin run-history/status surfaces where available.
- **FR-022**: The system MUST NOT invent notifications for unsupported or unverified information presented as confirmed; verification labels MUST match the evidence strength.
- **FR-023**: Email, SMS, and push notifications are out of scope unless already supported by the product; in-app notifications only for this feature.
- **FR-024**: `IMPORTANT_CINEMA_NEWS` MUST be created for each newly saved, non-duplicate cinema article from a **trusted/verified source** (per existing source verification rules). Untrusted or rejected sources MUST NOT emit this notification.

### Key Entities

- **Catalogue Update Notification**: A durable, shareable (or scoped) record of a meaningful automated change—type/category, title, message, linked entity type and id, source attribution, verification label, creation time, deduplication key, and optional metadata (e.g., image URL, grouped field summary).
- **Notification Read State**: Per-viewer (or per-session) record of whether a given notification has been read and when; never used to authorize access by trusting a client-posted identity alone.
- **Agent Run Notification Summary**: Counts attached to an agent run describing how many notifications were created, deduplicated/skipped, or failed to emit.
- **Linked Entity**: Movie, person, news item, or event referenced by a notification for click-through and thumbnail.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After a movie becomes publicly listed, exactly one `NEW_MOVIE` notification is available to admins for that movie (no notification on the earlier pending create; no duplicates on immediate retry).
- **SC-002**: A meaningful persisted update to an existing movie produces a notification in the correct category; a no-op / unchanged reprocess produces zero new notifications for that change.
- **SC-003**: Duplicate source articles, untrusted/rejected sources, and failed catalogue writes produce zero notifications for those outcomes; each newly saved non-duplicate article from a trusted/verified source produces at most one `IMPORTANT_CINEMA_NEWS` notification.
- **SC-004**: Concurrent or retried agent processing of the same change results in a single notification for that deduplication key (verified in automated tests).
- **SC-005**: Unauthenticated callers and other admins cannot list or alter another admin’s private read state; authorized mark-read and mark-all-read change that admin’s unread counts as expected.
- **SC-006**: With unread items present, a signed-in admin sees the toolbar badge within one page load and can open a notification and reach the linked entity in under 30 seconds on a normal connection.
- **SC-007**: While the app remains open, a newly available notification updates the badge within the documented refresh window (or on window focus) without requiring a full reload; leaving the page stops refresh work.
- **SC-008**: In a sample of agent runs that mix creates, updates, rejects, and duplicates, fewer than 5% of emitted notifications are judged “noise” (insignificant metadata-only) by a product reviewer using the configured meaningful-change rules.
- **SC-009**: Existing catalogue browsing, search, agent scheduling, and admin flows continue to work; notification failures do not take down the site or halt agent source processing.
- **SC-010**: Automated tests cover create-once notification, meaningful update, no-change, failed write, dedupe/concurrency, unread/mark-read/mark-all, and auth boundaries; regressions from this feature are fixed before calling the work done.

## Assumptions

- Notifications are in-app only for **signed-in admins**; no new email/SMS/push channel; no public visitor notification feed in this feature.
- `NEW_MOVIE` fires on public listing / approval, not on pending-review create.
- `IMPORTANT_CINEMA_NEWS` fires for newly saved non-duplicate articles from trusted/verified sources.
- Emission hooks into the existing News Agent / catalogue enrichment execution path and the admin publication/approve path where public listing occurs; no second background scheduler.
- The product already has a main toolbar with search; the bell is additive beside search for authenticated admins.
- Meaningful-change rules exclude trivial metadata (e.g., internal timestamps, demo flags, no-op rewrites).
- Durable storage uses the application’s existing primary data store and conventions (the request’s “MongoDB model” language is treated as a logical data model; physical technology follows the current product).
- Shared notification events + per-admin read receipts avoid duplicating identical global events per admin.
- If real-time push is not already available, modest polling plus focus refresh is acceptable; expected delay will be documented at implementation time.
- Existing notification preference settings will be respected if already present; otherwise, volume is controlled via dedupe, grouping, and meaningful-change filters only.
- Deep links reuse existing routes for movies, people, news, and events.
- Admin agent run history/status surfaces are extended for notification counts rather than inventing a parallel ops console.
- Constitution constraints apply: Kannada-first labels where user-facing, accessible craft, data-separated UI, and no hardcoded fake production notifications.

## Out of Scope

- Separate notification microservice or standalone app
- A second agent or cron dedicated to notifications
- Redesigning the full toolbar or site chrome
- Email, SMS, or mobile push delivery
- Inventing end-user social accounts solely for this feature (unless clarification selects a future end-user model and explicitly expands scope)
- Notifying on every minor field touch or every raw source fetch
