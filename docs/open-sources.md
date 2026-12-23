# Open sources for film list + release dates

Chitrapata owns canonical `verifiedReleaseDate`. External providers are **evidence only**.

## Best open / ToS-safe providers (automated)

| Rank | Source | Access | Strength | Weakness |
|-----:|--------|--------|----------|----------|
| 1 | **TMDB** API | Free key | Discover, cast, posters, **country theatrical** via `/movie/{id}/release_dates` (IN type 2/3) | Crowdsourced; primary date often wrong for Sandalwood |
| 2 | **Wikidata** SPARQL | No key (CC0) | P577 release + P4947 TMDB + P345 IMDb; **year directory** | Sparse for some recent titles |
| 3 | **Wikipedia** MediaWiki API | No key | Category `{year} Kannada-language films` for directory cross-check | Categories incomplete; list-page free links are noisy — not used for create |
| 4 | **Google News RSS** | No key | Current-year **in-production** Kannada titles | Headlines only |
| 5 | **Google CSE** (optional) | `GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX` | Broader web discovery | Free quota limited |
| 6 | **OMDb** | Free key (non-commercial ToS) | IMDb-linked dates | Rate limits |
| 7 | **TOI Latest Kannada Movies** listing | No key (public HTML) | Titles + listed theatrical dates for Sandalwood | Markup can change; evidence only |

Prefer **TMDB India theatrical** over `primary_release_date` when validating Kannada theatrical releases.

### Release date evidence order (provisional)

For working `releaseDate` / review proposals (not `verifiedReleaseDate`):

1. **TMDB** — primary evidence provider  
2. **Times of India Kannada** listing — second source  

Chitrapata still owns canonical `verifiedReleaseDate`; neither source auto-confirms it alone.

### Times of India — Latest Kannada Movies

Monthly Cinema Intelligence discovers titles and listed release dates from:

`https://timesofindia.indiatimes.com/entertainment/latest-new-movies/kannada-movies`

Registered as source `Times of India Kannada` (`NEWS_PUBLICATION`, crawl allowed). Non-Kannada language cards on the page are skipped. Dates feed provisional/evidence paths only — never sole authority for `verifiedReleaseDate`.

### Google — films in production (current year)

Registered as discovery sources `Google News` + `Google`. Used by the monthly agent via `discoverInProductionFromGoogle()`:

```bash
# Seed sources (includes Google)
pnpm --filter @chitrapata/database seed:intelligence

# Dry-run Google production discovery for this year
pnpm --filter @chitrapata/intelligence discover:google
```

Candidates are `DISCOVERY_ONLY` — they create/propose film records with production-status hints; they never set `verifiedReleaseDate` alone.

## Cross-check / editorial (do not scrape)

| Source | Type | Notes |
|--------|------|-------|
| Cinema Express Kannada | NEWS_PUBLICATION | Strong for date locks / announcements |
| The Hindu (entertainment) | NEWS_PUBLICATION | Reliable confirmation |
| Filmibeat Kannada | NEWS_PUBLICATION | Release calendars |
| Times of India Kannada (news) | NEWS_PUBLICATION | Secondary editorial — listing page is automated above |
| KFCC / CBFC / Academy | Institutional | Cert / industry — not always theatrical date |
| BookMyShow / Paytm | BOOKING_PLATFORM | Use only with authorized API — never scrape |

## Validate catalog

```bash
# Report only
pnpm --filter @chitrapata/database validate:releases

# Apply provisional updates from open consensus (+ trade-press fixes where coded)
pnpm --filter @chitrapata/database validate:releases -- --apply

# Single title
pnpm --filter @chitrapata/database validate:releases -- --apply --film=Brindavihari
```

Report written to `docs/release-date-validation.json`.

## Decision rules

See `decideReleaseDateUpdate()` and `docs/source-hierarchy.md`.

- Empty provisional + open claim → `set_provisional`
- Open sources disagree with provisional → update when TMDB IN theatrical / multi-source agree; else `propose`
- Never write `verifiedReleaseDate` from TMDB or Wikidata alone

## Missing posters & trailers

**Posters:** TMDB → Wikipedia/Wikidata → optional Google CSE images.

**Trailers:** **YouTube only** (YouTube Data API v3 search — not TMDB videos).

```bash
# All movies missing a trailer (YouTube Data API)
pnpm --filter @chitrapata/database backfill:trailers -- --missing-only
pnpm --filter @chitrapata/database backfill:trailers -- --year=2026 --missing-only
pnpm --filter @chitrapata/database backfill:trailers -- --limit=50

# Combined poster + YouTube trailer enrich
pnpm --filter @chitrapata/database enrich:media -- --trailers-only
```

Auth: Prefer `YOUTUBE_API_KEY` with **YouTube Data API v3** enabled. If that API is off, falls back to `GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX` searching `site:youtube.com` (still YouTube videos only). Default free quotas are small (~100 searches/day). Reports: `docs/youtube-trailer-backfill.json`.

## News Agent (Kannada cinema headlines)

Pipeline: **C2A / Chitrapata starts → News Agent → collect sources → fetch → extract Kannada cinema → identify movie/person → dedupe → verify source → save Postgres → frontend**.

Canonical store is **PostgreSQL `NewsArticle`** (not MongoDB).

```bash
# Dry-run
pnpm --filter @chitrapata/intelligence ingest:news -- --dry-run --limit=15

# Persist articles
pnpm --filter @chitrapata/intelligence ingest:news -- --limit=25

# Or via API (dev)
curl -X POST "http://localhost:4000/api/news/ingest?limit=20"
```

`GET /api/news/feed` returns curated agent articles when present; otherwise live Google News RSS. Report: `docs/news-agent-run.json`.

## People — actors & actresses (photos + public profiles)

Discover Kannada talent from **Google News RSS** (+ optional CSE), resolve via **TMDB**, then fill portraits from TMDB → Wikidata → Wikipedia → Google CSE image search (including public social CDN hits). Public profile URLs (Instagram / X / IMDb / Wikipedia) are stored as deep links only — **never** login scrapes.

```bash
# Discover names from Google (dry)
pnpm --filter @chitrapata/intelligence discover:people

# Upsert Person rows via TMDB match
pnpm --filter @chitrapata/intelligence discover:people -- --apply --limit=40

# Fill / refresh portraits + social links
pnpm --filter @chitrapata/database enrich:people -- --missing-only --limit=50
pnpm --filter @chitrapata/database enrich:people -- --discover --query="Yash Kannada actor"
pnpm --filter @chitrapata/database enrich:people -- --refresh --limit=20
```

Reports: `docs/people-discovery.json`, `docs/people-enrichment.json`. Auth: `TMDB_API_KEY`; optional `GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX`.
