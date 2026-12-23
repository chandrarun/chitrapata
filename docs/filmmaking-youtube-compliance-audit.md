# C2A Filmmaking YouTube Tutorial Collection — Compliance Audit

**Date**: 2026-10-11  
**Scope**: Existing filmmaking tutorial tool (Spec Kit `008-filmmaking-learning-hub`)  
**Storage**: PostgreSQL / Prisma — **not MongoDB**  
**Status**: Audit + remediation applied in codebase (see companion docs). This document is **not** a legal opinion or external approval.

## Verdict

Automated **Playwright browser scraping** of `youtube.com` was the live discovery path for filmmaking tutorials. That conflicts with Spec Kit **FR-044a** (YouTube Data API only for MVP discovery) and creates ToS / access-restriction risk. Embedding alone does **not** make collection or metadata copying compliant.

No transcript download, media download, or rehosting was found. Public playback uses official YouTube iframes. Discovery is admin-triggered (no filmmaking cron in `apps/api` boot).

## Data flow (pre-remediation)

```
Admin POST /api/admin/filmmaking/agent/run { action: "discovery" }
  → runFilmmakingAgent → runDiscovery
  → runFilmmakingBrowserScrape (Node spawn)
  → scrape_filmmaking.py + YoutubeBrowser (Playwright)
  → youtube.com/results | /@handle/videos | watch enrich
  → FilmmakingVideo rows (PENDING_REVIEW) in PostgreSQL
```

**Compliant-adjacent path (manual):**  
`POST /videos/submit` → URL parse (no HTML scrape) → optional `videos.list` → PENDING_REVIEW → admin approve.

## Relevant files

| Area | Paths |
|------|--------|
| Browser scrape bridge | `packages/intelligence/src/agent/filmmakingBrowserScrape.ts` |
| Agent runner | `packages/intelligence/src/agent/filmmakingRunner.ts` |
| Python scraper | `scripts/python/youtube_url_scraper/scrape_filmmaking.py`, `browser.py` |
| Data API helpers | `packages/database/src/youtube/filmmaking.ts` |
| Admin API | `apps/api/src/routes/adminFilmmaking.ts` |
| URL parse | `apps/api/src/lib/filmmakingUrl.ts` |
| Public UI | `apps/web/src/pages/filmmaking/*`, `FilmmakingVideoModal.tsx` |
| Admin UI | `apps/web/src/pages/admin/filmmaking/*` |
| Spec | `specs/008-filmmaking-learning-hub/spec.md` (FR-044 / FR-044a) |

## Stored fields (`FilmmakingVideo`)

Title, descriptions, slug, platform, `externalVideoId`, `videoUrl`, `embedUrl`, `thumbnailUrl` (remote), channel name/url/id, duration, language, scores, status, source links, evidence rows, department/topic joins. Thumbnails are remote URLs — not downloaded binary.

## Risks (pre-remediation)

1. Browser scrape of YouTube HTML / UI selectors (consent click, UA spoofing).
2. Spec drift: FR-044a forbids scrape; discovery used scrape.
3. Copied titles/descriptions from scrape or API without clear editorial/removal workflow fields.
4. Multi-channel `search.list` aggregation exists in helpers but was unused by discovery — must not be silently re-enabled as a scrape replacement without policy review.
5. Privacy/terms pages did not describe filmmaking embeds or third-party players.

## Proposed / applied changes

| Change | Action |
|--------|--------|
| Disable browser scrape in production and by default | Applied — discovery rejects scrape; Python entry hard-exits unless explicitly allowed in non-production |
| Do not auto-switch to multi-channel Data API search | Applied — search aggregation remains off; documented in `filmmaking-youtube-api-use-case.md` |
| Prefer admin URL submit + editorial curation | Enhanced submit + learning notes / review / removal fields |
| Official embed, no player overlays | Audited; privacy-enhanced host allowed; attribution + disclaimer on public pages |
| Governance copy | Privacy, Contact, Terms, filmmaking hub disclaimer |
| Tests + dry-run inventory | Added |

## Remaining compliance questions (need human / legal review)

1. Whether single-ID `videos.list` on admin-submitted URLs is approved under your YouTube API project terms.
2. Whether storing remote thumbnail URLs and API/copied descriptions requires additional licenses or must be admin-authored only.
3. Multi-channel catalogue via `search.list` — **not enabled**; requires explicit product/legal approval before any enablement.
4. Contact email and DMCA/copyright agent details for production.
5. Whether privacy-enhanced mode (`youtube-nocookie.com`) is preferred org-wide (it does not eliminate player data collection).

## Deployment steps

1. Deploy code with scrape disabled (default).
2. Do **not** set `FILMMAKING_BROWSER_SCRAPE_ENABLED=true` in production.
3. Run dry-run inventory: `pnpm exec tsx scripts/audit-filmmaking-scrape-origin.ts` (or documented command) — review scraped-origin rows; do not bulk-delete.
4. Confirm admins use Library **Submit URL** + Pending review.
5. Optionally enable `FILMMAKING_YOUTUBE_VIDEOS_LIST_ENABLED=true` only after confirming API use case approval (see companion doc).
6. Update production contact/copyright email on Contact/Terms pages.
