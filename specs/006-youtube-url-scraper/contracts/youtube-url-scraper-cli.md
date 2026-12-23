# Contract: YouTube URL Scraper CLI

**Feature**: 006-youtube-url-scraper  
**Date**: 2026-10-03  
**Updated**: Progress lines + cooperative stop for Intelligence

## Setup

```bash
cd scripts/python/youtube_url_scraper
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
playwright install chromium
```

## Command

```bash
python scrape_full_movies.py [flags]
```

### Flags

| Flag | Default | Behavior |
|------|---------|----------|
| `--dry-run` | off | Discover + verify; no DB writes |
| `--missing-only` | on (unless `--refresh`) | Skip APPROVED/PENDING FULL_MOVIE |
| `--refresh` | off | Allow re-search when PENDING exists |
| `--limit=N` | unlimited | Max movies |
| `--year=YYYY` | none (CLI); **required via Intelligence** | Filter catalogue year |
| `--headed` | off | Visible browser |
| `--run-id=UUID` | optional | Correlates progress file with API run |
| `--progress-file=PATH` | `docs/youtube-url-scraper-progress.json` | Live progress JSON |
| `--stop-file=PATH` | `docs/youtube-url-scraper.stop` | Cooperative stop flag |

### Progress protocol

Before each film and after each outcome, update progress file and print one stdout line:

```text
PROGRESS|{"runId":"...","index":3,"total":40,"currentMovie":{"id":"...","titleEn":"...","year":2020},"phase":"searching","counters":{...},"recentOutcomes":[...]}
```

Between films: if stop file exists, set status `stopped`, write final report with `stopped: true`, exit 0.

### Environment

| Variable | Required |
|----------|----------|
| `DATABASE_URL` | Yes |

### Report

`docs/youtube-url-scraper-report.json` — includes `headed`, `blocked`, `stopped`, samples.

## Downstream

Public Watch / admin approve unchanged (004/005).
