# Contract: Public Filmmaking API

**Base path**: `/api/filmmaking`  
**Auth**: None (public)  
**Rule**: Video endpoints return only `status=APPROVED` resources that are publicly available (not `UNAVAILABLE` / `REJECTED` / `PENDING_REVIEW` / `ARCHIVED`).  
**No difficulty fields** in request or response.  
**No quality/AI scores or evidence** on list-card shapes (admin-only).

## GET `/api/filmmaking/departments`

List active departments ordered by `displayOrder`.

**Response** `200`:
```json
{
  "data": [
    {
      "id": "uuid",
      "code": "CINEMATOGRAPHY",
      "slug": "cinematography",
      "nameEn": "Cinematography",
      "nameKn": null,
      "descriptionEn": "...",
      "descriptionKn": null,
      "icon": null,
      "displayOrder": 3,
      "approvedCount": 28
    }
  ]
}
```

MVP: exactly four active rows when seeded.  
`approvedCount` (optional but preferred): count of approved available videos linked to the department for hub cards.

## GET `/api/filmmaking/departments/:slug`

Department detail + active topics for that department (topics support optional filters / admin parity; public UI should not treat this array as a mandatory chip wall).

**Response** `200`: department object + `topics: [{ id, slug, nameEn, nameKn, displayOrder }]` + optional `approvedCount`  
**Response** `404`: unknown or inactive slug

## GET `/api/filmmaking/departments/:slug/videos`

Paginated approved videos for department.

**Query**:
| Param | Notes |
|-------|-------|
| page | default 1 |
| limit | default 20, max 50 |
| search | title/description/channel |
| language | LearningLanguage |
| topic | topic slug (optional secondary filter) |
| contentType | VideoContentType |
| sort | `recommended` \| `newest` (aliases: `relevance`→recommended, `latest`→newest). `quality` MAY map to recommended for public but MUST NOT expose raw scores on cards |

**Response** `200`:
```json
{
  "data": {
    "items": [ /* FilmmakingVideoCard */ ],
    "page": 1,
    "limit": 20,
    "total": 42
  }
}
```

## GET `/api/filmmaking/videos`

Cross-department approved library (same filters as above + optional `department` slug).  
Used by homepage sample / Featured strip (limit small, e.g. 4–8).

## GET `/api/filmmaking/videos/:slug`

Approved video detail for shareable page / modal hydrate.

**Response** `200` includes: title, descriptions, platform, embedUrl (allowlisted), videoUrl, thumbnailUrl, channel*, language, contentType, durationSeconds, departments[], topics[]  
Scores/evidence MAY be omitted from public detail even if stored (prefer omit for MVP public).  
**Response** `404`: missing, not approved, or unavailable

### FilmmakingVideoCard (list shape)

```json
{
  "id": "uuid",
  "slug": "understanding-exposure",
  "title": "Understanding Exposure",
  "thumbnailUrl": "https://...",
  "channelName": "ARRI Academy",
  "language": "ENGLISH",
  "contentType": "TUTORIAL",
  "departments": [{ "slug": "cinematography", "nameEn": "Cinematography" }],
  "topics": [{ "slug": "exposure", "nameEn": "Exposure" }]
}
```

Explicitly **absent**: `difficulty`, `qualityScore`, `relevanceScore`, `classificationReason`, `evidence`.

## Search integration

`GET /api/search?q=` gains optional filmmaking hits:

```json
{
  "filmmaking": [
    { "slug": "...", "title": "...", "departmentNameEn": "...", "thumbnailUrl": "..." }
  ]
}
```

Only APPROVED; empty array when none.
