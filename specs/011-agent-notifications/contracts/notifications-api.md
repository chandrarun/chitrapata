# Contract: Admin Notifications API

**Feature**: `011-agent-notifications`  
**Auth**: All endpoints require `requireAdmin` (Bearer / `x-admin-token`).  
**Base path**: `/api/admin/notifications` (recommended)

Unauthenticated → `401`. Non-admin → `403`.

---

## GET `/api/admin/notifications`

Paginated notifications newest-first, with **current admin** read state.

**Query**:
| Param | Notes |
|-------|--------|
| page | default 1 |
| pageSize | default 20, max 50 |
| unreadOnly | optional `true` |

**Response `200`**:

```json
{
  "data": [
    {
      "id": "…",
      "type": "NEW_MOVIE",
      "title": "…",
      "message": "…",
      "entityType": "MOVIE",
      "entityId": "…",
      "entitySlug": "…",
      "imageUrl": "https://…",
      "sourceUrl": "https://…",
      "sourceName": "Cinema Express",
      "verificationStatus": "REPORTED",
      "createdAt": "2026-10-09T12:00:00.000Z",
      "read": false,
      "readAt": null,
      "href": "/movies/example-slug"
    }
  ],
  "pagination": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 }
}
```

`href` is a client-usable path derived from entity type/slug (movies, people, news).

---

## GET `/api/admin/notifications/unread-count`

**Response `200`**:

```json
{
  "data": { "unreadCount": 7 }
}
```

Badge: show count if `1..99`, `99+` if `>99`, hide if `0`.

---

## PATCH `/api/admin/notifications/:id/read`

Marks one notification read for the **authenticated** admin only.

**Response `200`**:

```json
{
  "data": { "id": "…", "read": true, "readAt": "2026-10-09T12:05:00.000Z" }
}
```

| Status | When |
|--------|------|
| `404` | Notification not found |
| `401`/`403` | Auth failure |

Idempotent if already read.

---

## PATCH `/api/admin/notifications/read-all`

Marks all notifications read for the authenticated admin.

**Response `200`**:

```json
{
  "data": { "markedCount": 12 }
}
```

---

## DELETE

Not required for v1.

---

## Emission side effects (not separate public APIs)

| Trigger | Notification |
|---------|----------------|
| `POST /api/admin/movies/:idOrSlug/publication` `{ "action": "approve" }` success | `NEW_MOVIE` (dedupe key `NEW_MOVIE:{movieId}`) |
| News Agent trusted article create | `IMPORTANT_CINEMA_NEWS` |
| Catalogue enrichment meaningful apply | update categories (grouped per movie/run when appropriate) |

Pending create / reject / duplicate / failed write → no notification.

---

## Admin news-agent status (extend existing)

`GET /api/admin/news-agent/status` summary / recent runs MAY include:

```json
{
  "notificationsCreated": 2,
  "notificationsSkipped": 5,
  "notificationsFailed": 0
}
```

Exact names match `NewsAgentRun` columns.

---

## Auth / ownership rules

- Read state always scoped to `req.admin.id` from verified session.
- Ignore any client body field claiming `adminUserId` / `userId` for ownership.
- Mark-all only affects the current admin’s `NotificationRead` rows.
