# Data Model: Agent Catalogue Update Notifications

**Feature**: `011-agent-notifications`  
**Store**: PostgreSQL (Prisma)  
**Date**: 2026-10-09

## Enums

### NotificationType

| Value | Meaning |
|-------|---------|
| `NEW_MOVIE` | Movie became publicly listed |
| `MOVIE_DETAILS_UPDATED` | Meaningful movie details persisted |
| `CAST_CREW_UPDATED` | Cast/crew link or verified credit change |
| `RELEASE_DATE_UPDATED` | Release date added/changed (evidence-backed) |
| `TRAILER_POSTER_RELEASED` | New poster / teaser / trailer saved |
| `THEATRICAL_RELEASE_UPDATED` | Theatrical release details changed |
| `OTT_RELEASE_UPDATED` | OTT platform/release details changed |
| `IMPORTANT_CINEMA_NEWS` | New non-duplicate article from trusted source |

### NotificationEntityType

`MOVIE` | `PERSON` | `NEWS` | `EVENT`

## Notification (shared event)

| Field | Type | Notes |
|-------|------|-------|
| id | UUID PK | notificationId |
| type | NotificationType | category |
| title | String | short headline |
| message | String/Text | concise body |
| entityType | NotificationEntityType | |
| entityId | String | FK-like id of movie/person/news/event |
| entitySlug | String? | optional for deep links without extra lookup |
| imageUrl | String? | poster/thumbnail if already available |
| sourceUrl | String? | |
| sourceName | String? | |
| verificationStatus | VerificationStatus? | reuse existing enum or string mirror |
| deduplicationKey | String unique | deterministic identity |
| metadata | Json? | e.g. changedFields[], agentRunId |
| newsAgentRunId | String? | optional link to NewsAgentRun |
| createdAt | DateTime | default now |

**Indexes**:
- unique `deduplicationKey`
- `(createdAt DESC)` for chronological list
- `(entityType, entityId)` for entity lookup
- `(type, createdAt)` optional

## NotificationRead (per-admin)

| Field | Type | Notes |
|-------|------|-------|
| id | UUID PK | |
| notificationId | UUID FK → Notification | onDelete Cascade |
| adminUserId | UUID FK → AdminUser | onDelete Cascade |
| readAt | DateTime | default now |

**Indexes / constraints**:
- unique `(notificationId, adminUserId)`
- `(adminUserId, readAt)` for “mark all” / analytics

**Unread rule**: Notification exists AND no NotificationRead for current admin.

## NotificationOutbox (recoverability)

| Field | Type | Notes |
|-------|------|-------|
| id | UUID PK | |
| deduplicationKey | String unique | same key as intended Notification |
| payload | Json | fields needed to create Notification |
| attempts | Int | default 0 |
| lastError | String? | |
| createdAt | DateTime | |
| processedAt | DateTime? | null until success |

Drain best-effort at end of news agent run / process start. Delete or mark processed on successful idempotent emit. **No separate cron** — piggyback on existing agent execution.

## NewsAgentRun (extend)

| Field | Type | Default |
|-------|------|---------|
| notificationsCreated | Int | 0 |
| notificationsSkipped | Int | 0 |
| notificationsFailed | Int | 0 |

## Relationships

```text
AdminUser 1──* NotificationRead *──1 Notification
NewsAgentRun 1──* Notification (optional)
NotificationOutbox ──(logical)──► Notification via deduplicationKey
```

## Validation rules

- Emit only after successful entity persistence (or approve transition).
- `NEW_MOVIE`: only when `publicationStatus` becomes `PUBLIC` from `PENDING_REVIEW`.
- `IMPORTANT_CINEMA_NEWS`: only after trusted news create (not duplicate/reject).
- Unique `deduplicationKey` enforces at-most-once visible event.
- Clients never set `adminUserId` for authorization; server uses session admin id for reads/writes to NotificationRead.
- Do not create Notification rows for pending-review movie creates.

## State transitions

### Movie → NEW_MOVIE

```text
PENDING_REVIEW --admin approve--> PUBLIC  ⇒  emit NEW_MOVIE (once)
PUBLIC + enrich  ⇒  update categories (not NEW_MOVIE)
REJECTED  ⇒  no NEW_MOVIE
```

### Read state

```text
[no NotificationRead] = unread for that admin
mark one / mark all ⇒ upsert NotificationRead
```
