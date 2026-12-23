# TMDB integration

Chitrapata imports **Kannada** titles from [The Movie Database](https://www.themoviedb.org/) (`with_original_language=kn`).

## 1. Get an API key (free)

1. Create an account at https://www.themoviedb.org/
2. Open https://www.themoviedb.org/settings/api
3. Request an **API Key (v3 auth)**
4. Put it in the repo root `.env`:

```env
TMDB_API_KEY=your_key_here
```

Also copy into `packages/database/.env` (or run import from root after syncing).

## 2. Import

```bash
# From repo root — 3 pages (~60 movies), remove old demo rows
pnpm db:import:tmdb -- --pages=3 --replace-demo

# Or more pages (max 10 in script)
pnpm db:import:tmdb -- --pages=5 --replace-demo --cast=10
```

## 3. Restart API + refresh web

```bash
pnpm --filter @chitrapata/api dev
pnpm --filter @chitrapata/web dev
```

Open http://localhost:5173 — movies/people come from Postgres (TMDB-sourced).

## Attribution

## Authority

TMDB is an **evidence provider**, not the owner of release dates. Chitrapata stores TMDB dates as provisional `releaseDate` / Evidence only. Canonical `verifiedReleaseDate` is set by the Cinema Intelligence Agent via the configured source hierarchy — never from TMDB alone.

This product uses the TMDB API but is **not** endorsed or certified by TMDB.
Posters/backdrops are loaded from `image.tmdb.org` per TMDB terms.
