# Contract: Intelligence Center Ops (API surfaces)

**Feature**: `012-intelligence-center-ops`  
**Auth**: Admin (`requireAdmin`) unless noted

## Reused (no shape change required)

| Method | Path | Center use |
|--------|------|------------|
| GET | `/api/admin/news-agent/status` | Daily ops live status |
| POST | `/api/intelligence/run/news` | News run |
| POST | `/api/intelligence/run/daily` | Daily release/theatre |
| POST | `/api/intelligence/run` | Monthly |
| POST | `/api/intelligence/run/full-movies` | Full Movie Agent |
| POST | `/api/intelligence/run/youtube-scraper` | Advanced scraper |
| GET | `/api/admin/movies?publicationStatus=PENDING_REVIEW&pageSize=1` | Pending count via `pagination.total` |
| GET/POST | `/api/intelligence/updates*` | Needs Review |
| POST | `/api/admin/social/discovery/person/:personId` | Social Discover CTA |

## Behavioral contract

- Daily (and monthly/news) **new** `Movie` rows MUST persist `publicationStatus = PENDING_REVIEW`.
- Public `GET /api/movies*` and `GET /api/search` movie results MUST continue to filter `PUBLIC` only.

## Out of contract

- New scheduler endpoints
- Surfacing catalogue-backfill / pending-title-audit as primary Center buttons
- Deleting YouTube scraper API
