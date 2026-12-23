# Implementation Plan: YouTube URL Scraper with Movie Verification

**Branch**: `006-youtube-url-scraper` | **Date**: 2026-10-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/006-youtube-url-scraper/spec.md` (browser automation + Intelligence year kickstart clarifications)

## Summary

Keep the **Playwright browser Python scraper** (search → verify → PENDING). Extend **Intelligence Center** so kickstart **requires a catalogue year**, loads eligible films for that year from Postgres, runs the Python scraper for that set only (all eligible by default; optional limit), **streams live progress** (current title, n of N, recent outcomes) to the admin UI, supports **Stop after current film** (keep PENDING already written), and **Run vs Preview** (apply PENDING vs dry-run).

## Technical Context

**Language/Version**: Python 3.11+ (Playwright scraper); TypeScript (API runner + Intelligence UI)

**Primary Dependencies**: `playwright`, `psycopg[binary]`, `python-dotenv`; Express/Nest-style API routes already in `apps/api`; React admin Intelligence page

**Storage**: PostgreSQL `Movie` + `Video` (FULL_MOVIE PENDING); progress/stop via files under `docs/` (or `tmp/`) for the active run — no new Prisma tables required for v1

**Testing**: Manual quickstart — year required UI gate, live progress during dry-run, Stop mid-batch, apply writes PENDING

**Target Platform**: Operator workstation (Playwright Chromium) + local/admin API

**Project Type**: Operator CLI + admin Intelligence integration

**Performance Goals**: Polite per-film browser delays (~2–4s+); UI progress refresh ≤2s; year batches may run many minutes

**Constraints**: Year required for Intelligence kickstart; missing-only default; never auto-approve; headless default; Stop = after current film; no rollback of PENDING; skip when no full-movie-length match

**Scale/Scope**: One active Intelligence scraper run at a time; catalogue year batches (optional limit)

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Kannada-First | Pass | Year-scoped Kannada catalogue discovery |
| II. Data-Separated UI | Pass | Writes typed Video; UI consumes API progress/status |
| III. Differentiator First | Pass | Improves Watch completeness |
| IV. Mobile-First PWA | Pass | Admin Intelligence only; no public UI change |
| V. Accessible craft | Pass | Clear current-film + progress text for operators |
| Stack / workflow | Pass | Python remains operator tooling; TS admin/API unchanged in stack identity |
| No copyrighted scrape | Pass with constraint | Public metadata only; PENDING + human approve |

**Gate result**: PASS

**Post-design re-check**: PASS — async kickstart + file-based progress/stop; reuses Video review model; no media download.

## Project Structure

### Documentation (this feature)

```text
specs/006-youtube-url-scraper/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── youtube-url-scraper-cli.md
│   └── intelligence-youtube-scraper-api.md
└── tasks.md
```

### Source Code (repository root)

```text
scripts/python/youtube_url_scraper/
├── scrape_full_movies.py      # --year required for intel; progress lines; stop-file check
├── browser.py / discover.py / verify.py / db.py / report.py
├── progress.py                # write progress JSON + check stop flag between films
└── …

apps/api/src/lib/youtubeScraperRunner.ts   # async spawn, parse progress, stop
apps/api/src/routes/intelligence.ts        # POST start, GET status, POST stop; year required
apps/web/src/pages/admin/IntelligenceCenterPage.tsx  # year required, live progress, Stop

docs/
├── youtube-url-scraper-report.json
├── youtube-url-scraper-progress.json      # live n/N + current + recent
└── youtube-url-scraper.stop               # presence = cooperative stop
```

**Structure Decision**: Keep discovery in Python; add cooperative progress/stop files so the existing spawn-based API can expose live status without WebSockets. Intelligence UI polls status while a run is active.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Async job + progress polling | Spec FR-013/016 need live current film + Stop during long year runs | Sync POST until exit blocks HTTP and cannot show mid-run progress |
| File-based progress/stop | Simple cross-process signal between Node spawn and Python loop | In-memory only dies if API restarts mid-run; DB job table is heavier for v1 |
