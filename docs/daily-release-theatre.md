# Daily Release & Theatre Intelligence

Extension of **Chitrapata Cinema Intelligence Agent** (`ChitrapataCinemaIntelligenceAgent`).

## Two workflows

| Workflow | Frequency | Purpose |
|----------|-----------|---------|
| Daily Release & Theatre | Configurable IST hours | Released Today / Running Today / showtimes |
| Monthly Film Intelligence | 10 or 30 days | Full knowledge-base reconciliation |

## Principles

- **Released Today** = Chitrapata `verifiedReleaseDate` == today + Kannada + theatrical evidence. TMDB alone never publishes this.
- **Running Today** = Movie + Theatre + Showtime evidence. Never `releaseDate <= today` alone.
- Canonical release dates are owned by Chitrapata; external providers are evidence only (`decideReleaseDateUpdate`).
- Missing show data = `UNKNOWN`, not `NO_SHOWS`.
- Do not scrape booking platforms without authorization (`SOURCE_UNAVAILABLE`).

## Schedule (env)

```text
DAILY_DISCOVERY_HOUR_IST=6
DAILY_VERIFICATION_HOUR_IST=10
DAILY_THEATRE_HOUR_IST=18
DAILY_RECONCILIATION_HOUR_IST=22
```

Timezone: `Asia/Kolkata`.

## Manual trigger

```bash
POST /api/intelligence/run/daily
{ "phase": "DAILY_RECONCILIATION" }
```

Phases: `DAILY_RELEASE_DISCOVERY` | `DAILY_RELEASE_VERIFICATION` | `DAILY_THEATRE_VERIFICATION` | `DAILY_RECONCILIATION`

## Public API

- `GET /api/movies/released-today`
- `GET /api/movies/running-today?city=Bengaluru`
- `GET /api/movies/upcoming`
- `GET /api/movies/recently-released?days=7`
- `GET /api/movies/:id/showtimes`
- `GET /api/theatres` · `/api/theatres/cities` · `/api/theatres/:id/shows`

## Kannada year directory

Kannada **talkie** cinema begins **1934** (*Sati Sulochana*, 3 March 1934).

Build / refresh the film directory from **Wikidata** (bulk) + **Wikipedia categories** (recent) + **TMDB** (from ~2000):

```bash
# Full talkie era → current year
pnpm --filter @chitrapata/database seed:year-directory -- --all

# Faster (skip per-title TMDB detail enrich)
pnpm --filter @chitrapata/database seed:year-directory -- --all --fast

# Range / single year
pnpm --filter @chitrapata/database seed:year-directory -- --from=1934 --to=2026
pnpm --filter @chitrapata/database seed:year-directory -- --year=2026
```

UI: `/movies` defaults to the **current year**, year filter lists **1934 → today**. API: `GET /api/movies?year=2026`, `GET /api/movies/years`.
