# Research: Agent Catalogue Update Notifications

**Feature**: `011-agent-notifications`  
**Date**: 2026-10-09

## 1. Storage technology (MongoDB wording vs product)

**Decision**: Use PostgreSQL / Prisma (existing primary store). Map the logical Notification model to Prisma models; do not introduce MongoDB.

**Rationale**: The monorepo already persists News Agent runs, movies, and admin users in PostgreSQL. A second database would violate “no separate application” and increase ops cost.

**Alternatives considered**: MongoDB collection as requested in the original brief — rejected for stack consistency.

---

## 2. Audience and API mounting

**Decision**: Admin-only. Mount notification routes behind `requireAdmin` (same JWT / `x-admin-token` as `/api/admin/*`). Prefer `/api/admin/notifications*` for consistency with admin surfaces; document alias if a flatter `/api/notifications` is used only when middleware still requires admin.

**Rationale**: Clarification Q1 → B. Public visitors must not list or mark notifications.

**Alternatives considered**: Public feed with localStorage read state — rejected by clarification.

---

## 3. Ownership / read-state shape

**Decision**:
- `Notification` — one row per event (global to admins).
- `NotificationRead` — `(notificationId, adminUserId)` unique; presence (or `readAt`) means read for that admin.
- Unread = notifications with no `NotificationRead` for `req.admin.id`.

**Rationale**: Matches FR-010/FR-011 without cloning event payloads per admin.

**Alternatives considered**: Embed `readByAdminIds[]` JSON on Notification — worse for indexing/unread counts; per-admin full copies — rejected by spec.

---

## 4. `NEW_MOVIE` emission point

**Decision**: Emit only in the admin publication approve path when status transitions `PENDING_REVIEW` → `PUBLIC` (`POST /api/admin/movies/:idOrSlug/publication` with `action: "approve"`). Do **not** emit from `catalogueEnrichment` on pending create.

**Rationale**: Clarification Q2 → B.

**Alternatives considered**: Emit on create — would notify before public listing; dual emit — more complexity than needed for v1.

---

## 5. Other emission points

| Category | Emit when |
|----------|-----------|
| `IMPORTANT_CINEMA_NEWS` | After successful `NewsArticle` create from a trusted/accepted source in `runNewsAgent` (not duplicates/rejects) |
| `MOVIE_DETAILS_UPDATED` / `CAST_CREW_UPDATED` / `RELEASE_DATE_UPDATED` / `TRAILER_POSTER_RELEASED` / `THEATRICAL_RELEASE_UPDATED` / `OTT_RELEASE_UPDATED` | After successful meaningful apply in `catalogueEnrichment` (and similar future hooks), **grouped per movie per run** where appropriate |
| `NEW_MOVIE` | On approve → PUBLIC only |

**Decision**: Centralize via `emitNotification(prisma, payload)` with unique `deduplicationKey`; swallow/log errors; write `NotificationOutbox` on failure for later retry from the same process (best-effort drain at end of `executeNewsAgentRun` or next run start)—no new scheduler.

**Rationale**: FR-005–FR-008, FR-020; no existing outbox — add minimal table rather than a message bus.

**Alternatives considered**: Full transactional outbox + worker process — overkill; sync-only emit with no retry — fails FR-020 recoverability.

---

## 6. Deduplication key

**Decision**: Deterministic string, e.g.:
- `NEW_MOVIE:{movieId}`
- `IMPORTANT_CINEMA_NEWS:{newsArticleId}`
- `MOVIE_DETAILS_UPDATED:{movieId}:{agentRunId}` (or hash of sorted changed fields within run)
- Field-specific high-impact: `RELEASE_DATE_UPDATED:{movieId}:{yyyy-mm-dd}` when a concrete date value is the identity

Enforce with Prisma `@@unique([deduplicationKey])` and treat unique-violation as skip (idempotent).

**Rationale**: Concurrent runs / retries (SC-004).

---

## 7. Realtime vs polling

**Decision**: No WebSocket/SSE exists. Poll `GET .../unread-count` (and optionally recent list when popover open) every **60 seconds** while an admin session is active; also refetch on `window` focus and after mark-read mutations. Document expected delay ≤60s (+ focus).

**Rationale**: Agent cadence is ~10 minutes; 10s polling is wasteful (spec).

**Alternatives considered**: Introduce SSE — deferred; poll every 10s — rejected by FR-018 guidance.

---

## 8. Toolbar UX

**Decision**: Show bell only when `authStore.admin` is set, immediately beside the search control in `Header.tsx`. Popover (not a full page) for v1; Lucide `Bell`. Badge `99+` / hide at 0. Mark-as-read on item activation; “Mark all as read” in popover footer.

**Rationale**: FR-001–FR-004, FR-016–FR-017; matches existing header patterns.

---

## 9. Agent run counters

**Decision**: Add `notificationsCreated`, `notificationsSkipped`, `notificationsFailed` (Int default 0) on `NewsAgentRun`; map from emission stats in `mapStatsToRunCounters` / finalize path. Approve-path emits may set `agentRunId` null and still appear in the notification list (not attributed to a news run).

**Rationale**: FR-021 / US4.

---

## 10. Delete endpoint

**Decision**: Omit DELETE in v1 (mark-read sufficient). Revisit if product later needs dismiss-from-feed.

**Rationale**: FR-015 optional; keep scope small.

---

## 11. Trusted source for news notifications

**Decision**: Reuse `verifyNewsSource` acceptance (`accepted: true`) as the “trusted/verified” gate for `IMPORTANT_CINEMA_NEWS`.

**Rationale**: Clarification Q3 → B; aligns with existing news agent.

---

## Resolved clarifications (from specify)

| Topic | Resolution |
|-------|------------|
| Audience | Admins only, per-admin read state |
| NEW_MOVIE timing | On public listing / approve |
| IMPORTANT_CINEMA_NEWS | New non-duplicate articles from trusted/verified sources |
