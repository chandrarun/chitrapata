# YouTube URL Scraper (operator tooling)

Discover YouTube full-movie candidates for Kannada catalogue films by opening
YouTube in an automated browser, searching, scraping results, **verifying**
against movie title/year signals, and writing `FULL_MOVIE` + `PENDING` rows to
Postgres. Public Watch stays gated until admin approval.

See full validation steps: [`specs/006-youtube-url-scraper/quickstart.md`](../../../specs/006-youtube-url-scraper/quickstart.md)

## Install (Windows)

```powershell
cd scripts/python/youtube_url_scraper
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
playwright install chromium
```

Ensure the **repo-root** `.env` has `DATABASE_URL` (same as Prisma).

## Run (CLI)

```powershell
# Dry-run headless for a year
python scrape_full_movies.py --dry-run --year=2020 --limit=5

# Visible browser (debug)
python scrape_full_movies.py --dry-run --year=2020 --limit=2 --headed

# Apply (writes PENDING only — never auto-approves for public Watch)
python scrape_full_movies.py --year=2020 --missing-only
```

### Progress / Stop (Intelligence)

- Progress file: `docs/youtube-url-scraper-progress.json` (+ `PROGRESS|{json}` stdout lines)
- Stop flag: create `docs/youtube-url-scraper.stop` to finish after the current film
- Flags: `--run-id`, `--progress-file`, `--stop-file`

Report: `docs/youtube-url-scraper-report.json`

## Intelligence Center

Admin → Intelligence → YouTube URL Scraper:

1. **Year is required**
2. Optional limit (blank = all eligible for that year)
3. Preview = dry-run; Run = write PENDING
4. Live panel shows current film + `n of N` + recent outcomes
5. **Stop** requests cooperative halt after the current film (keeps PENDING already written)

## Safety

- Never downloads video/audio files
- Never auto-approves for public Watch
- Headless by default; `--headed` for debugging
- On CAPTCHA/block: skip film, continue
- Stop does not roll back PENDING rows
