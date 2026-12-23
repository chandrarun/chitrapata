# Data Model: YouTube Full Movie Watch

**Feature**: 004-youtube-full-movie  
**Date**: 2026-10-02

## Enums

### `VideoType` (extend)

| Value | Meaning |
|-------|---------|
| `TEASER` | Existing |
| `TRAILER` | Existing |
| `SONG` | Existing |
| `INTERVIEW` | Existing |
| `OTHER` | Existing |
| **`FULL_MOVIE`** | **New** — feature-length film watch target on YouTube |

### `VideoReviewStatus` (new)

| Value | Meaning |
|-------|---------|
| `PENDING` | Discovery candidate; not shown publicly |
| `APPROVED` | Public Watch full movie may use this video |
| `REJECTED` | Hidden; do not republish without new admin action |

## Entity: `Video` (extend)

| Field | Type | Notes |
|-------|------|-------|
| id | UUID | Existing |
| titleEn / titleKn | String | Existing |
| type | VideoType | Include `FULL_MOVIE` |
| thumbnailUrl | String? | Prefer YouTube hqdefault |
| url | String | YouTube watch or embed URL |
| movieId | UUID? | Required for full-movie use |
| personId | UUID? | Unused for full movie |
| **reviewStatus** | VideoReviewStatus | **New**; default `APPROVED` for backward-compatible trailer/teaser rows |
| **channelTitle** | String? | **New**; discovery provenance |
| **durationSeconds** | Int? | **New**; optional filter/display |
| **discoveredAt** | DateTime? | **New**; set by discovery script |
| **reviewedAt** | DateTime? | **New**; set on approve/reject |
| **reviewNote** | String? | **New**; optional admin note |
| createdAt | DateTime | Existing |

### Validation rules

- `url` MUST parse to a YouTube video id for `FULL_MOVIE`.
- Public reads: `type = FULL_MOVIE` AND `reviewStatus = APPROVED` AND `movieId` set.
- At most one `APPROVED` + `FULL_MOVIE` per `movieId` (enforced in application transaction on approve/save).
- Trailers/teasers: keep `reviewStatus = APPROVED` by default so existing behavior unchanged.

### State transitions (`FULL_MOVIE`)

```text
(none) --discovery--> PENDING --approve--> APPROVED
                      PENDING --reject--> REJECTED
APPROVED --admin clear/replace--> deleted or superseded
REJECTED --admin force approve--> APPROVED (rare)
Admin paste URL --> APPROVED (immediate)
```

## Relationships

- `Movie` 1—* `Video` (existing). Public movie detail includes approved full-movie video in `videos` or a dedicated `fullMovie` projection.
- Discovery run is **not** a persisted entity in v1 (report JSON under `docs/` optional, like trailer backfill).

## Indexes

- Existing `@@index([movieId])`
- Consider `@@index([movieId, type, reviewStatus])` for “missing approved full movie” queries
