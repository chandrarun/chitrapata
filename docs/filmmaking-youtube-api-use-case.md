# Filmmaking YouTube API — Proposed Use Cases and Policy Gates

**Status**: Documentation prerequisite for any Data API enablement.  
**Not legal advice.** Multi-channel aggregation is **disabled** until explicitly approved.

## Use case A — Single-ID metadata on admin submit (narrow)

| Item | Detail |
|------|--------|
| Trigger | Admin submits one public YouTube URL |
| API | `youtube.v3.videos.list` for that video ID only |
| Purpose | Fill title/description/channel/duration/thumb URL when available |
| Not used for | Searching, recommending, or harvesting unrelated channels |
| Env gate | `FILMMAKING_YOUTUBE_VIDEOS_LIST_ENABLED=true` |
| Default | Off in safer remediation; admin must supply editorial `title` when off |
| Deletion | Admin archive/reject; no local media to delete; drop or null metadata on removal request as process requires |

**Prerequisite**: Confirm this use case is allowed under the project’s YouTube Data API ToS and quota project.

## Use case B — Multi-channel discovery via `search.list` (NOT ENABLED)

| Item | Detail |
|------|--------|
| Trigger | Automated discovery across many channels/queries |
| API | `youtube.v3.search.list` (+ videos.list) |
| Status | **Disabled.** Helpers may exist in code but discovery must not call them until approved. |
| Prerequisite | Product + policy review of multi-channel educational catalogue; Spec Kit FR-044a contemplated API search for MVP historically, but C2A remediation treats multi-channel aggregation as requiring fresh approval before re-enable. |

## Use case C — Browser scrape (FORBIDDEN in production)

| Item | Detail |
|------|--------|
| Method | Playwright / HTML scraping of youtube.com |
| Status | **Disabled** by default and always in `NODE_ENV=production` |
| Env | `FILMMAKING_BROWSER_SCRAPE_ENABLED` ignored in production |

## Collection method matrix (runtime)

| Method | Production | Notes |
|--------|------------|-------|
| Browser scrape | Never | Hard-disabled |
| `search.list` discovery | Off | Pending approval |
| Admin URL submit + ID parse | On | No page scrape |
| `videos.list` on submitted ID | Opt-in env | Use case A |
| Availability recheck `videos.list` | Existing agent action | Same single-ID family; review under API terms |
