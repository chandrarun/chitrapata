# Quickstart: Agent Catalogue Update Notifications

**Feature**: `011-agent-notifications`  
**Purpose**: Validate end-to-end admin notifications after implementation  
**Contracts**: [notifications-api.md](./contracts/notifications-api.md) · **Model**: [data-model.md](./data-model.md)

## Prerequisites

- API + web running (`npm run dev:api`, `npm run dev` / project scripts)
- Admin credentials available
- Database migrated (Notification / NotificationRead / optional Outbox + NewsAgentRun counters)
- News Agent may be enabled (`NEWS_AGENT_*`) but is not required for approve-path checks

## 1. Auth gate

1. Signed out: open site → notification bell must not expose an admin feed (hidden or inactive); `GET /api/admin/notifications/unread-count` without token → `401`.
2. Sign in as admin → bell appears beside search.

**Expect**: Unauthenticated API access denied; bell gated on admin session.

## 2. NEW_MOVIE on public approve (not pending create)

1. Ensure a movie exists with `publicationStatus = PENDING_REVIEW` (agent create or seed).
2. Confirm no `NEW_MOVIE` notification yet for that movie.
3. `POST /api/admin/movies/:slug/publication` with `{ "action": "approve" }` (admin token).
4. `GET /api/admin/notifications` → exactly one `NEW_MOVIE` for that movie.
5. Repeat approve / re-emit attempt → still one (dedupe).

**Expect**: SC-001 — notify on PUBLIC transition only.

## 3. IMPORTANT_CINEMA_NEWS

1. Trigger or simulate a News Agent ingest that creates a new article from a trusted source.
2. Confirm one `IMPORTANT_CINEMA_NEWS` for that article.
3. Re-ingest same URL/headline (duplicate) → no second notification.
4. Rejected/untrusted source path → no notification.

**Expect**: SC-003.

## 4. Meaningful update vs no-op

1. Run catalogue enrichment that applies a meaningful field (e.g. poster fill) on a PUBLIC movie → appropriate update notification (or grouped update).
2. Re-run with no changes → no new notification for that change identity.

**Expect**: SC-002.

## 5. Unread badge and mark read

1. With unread > 0, toolbar shows badge (`99+` if >99).
2. Open popover → list newest first; unread styling visible.
3. Activate one item → navigates to entity; that item becomes read; badge decreases.
4. “Mark all as read” → unread count `0`; badge hidden.
5. Second admin account (if available): their unread state independent of the first.

**Expect**: SC-005, SC-006.

## 6. Refresh behavior

1. While signed in, leave popover closed; create a new notification (approve another movie).
2. Within ~60s or on window focus, badge updates without full reload.
3. Navigate away / unmount → no duplicate poll storms (check network tab: one interval).

**Expect**: SC-007. **Refresh delay**: no WebSocket/SSE; unread badge polls every **60 seconds** and on window focus (≤60s expected lag).

## 7. Failure isolation

1. Force notification emit failure after a successful entity write (test double / temporary bad constraint).
2. Confirm entity remains saved; API still serves other routes; outbox or retry later creates the notification idempotently.

**Expect**: SC-009 / FR-020.

## 8. Agent run summary

1. Complete a news agent run that emits notifications.
2. `GET /api/admin/news-agent/status` → counters include `notificationsCreated` / skipped / failed as applicable.

**Expect**: FR-021.

## Automated checks

```bash
pnpm test:intelligence
# plus any API/notification tests added under apps/api or packages/intelligence
```

Fix regressions before declaring done. Do not claim pass without running these commands.

## Out of scope for this guide

- Email/SMS/push
- Public visitor notification feed
- Second notification scheduler
