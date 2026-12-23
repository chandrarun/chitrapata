# Quickstart: YouTube URL Scraper with Movie Verification

**Feature**: 006-youtube-url-scraper  
**Date**: 2026-10-03  
**Updated**: Intelligence year kickstart + live progress

Validate browser scrape + Intelligence year kickstart with live current-film UI and Stop. See [data-model.md](./data-model.md), [contracts/youtube-url-scraper-cli.md](./contracts/youtube-url-scraper-cli.md), [contracts/intelligence-youtube-scraper-api.md](./contracts/intelligence-youtube-scraper-api.md).

## Prerequisites

- Postgres + `DATABASE_URL` in repo-root `.env`
- Python 3.11+ venv with `pip install -r requirements.txt` and `playwright install chromium`
- API + web running; admin login to Intelligence Center

## 1. CLI dry-run (year scoped)

```bash
cd scripts/python/youtube_url_scraper
.\.venv\Scripts\activate
python scrape_full_movies.py --dry-run --year=2020 --limit=3
```

**Expect**: Only 2020 films; progress file updates; report `written: 0`.

## 2. Intelligence — year required

1. Open Admin → Intelligence Center → YouTube URL Scraper  
2. Leave year blank → Run stays disabled / errors with year required  
3. Enter a year that has missing full-movie films  

## 3. Intelligence — Preview with live progress

1. Check Preview; optional small limit  
2. Click Preview / Run  
3. **Expect**: Panel shows current movie title, `n of N`, recent outcomes updating while running  
4. Final summary when complete; no PENDING writes  

## 4. Intelligence — Apply Run

1. Uncheck Preview; set year; click Run  
2. **Expect**: Verified films create PENDING FULL_MOVIE; public Watch still hidden  
3. Approve one in admin movie edit → public Watch appears  

## 5. Intelligence — Stop

1. Start a year Run with enough films (or low delay test)  
2. Click Stop while a film is in progress  
3. **Expect**: Current film may finish; no further films; status `stopped`; PENDING already written remain  

## 6. Safety checks

| Case | Expect |
|------|--------|
| No year | Cannot start |
| Wrong year films | Never processed |
| No full-movie match | Skipped; continues |
| Concurrent second Start | Rejected while running |
| CAPTCHA block | Film blocked; continues |

## 7. Done when

- [ ] Year required enforced in UI + API  
- [ ] Live current title + n of N + recent outcomes while running  
- [ ] Preview writes nothing; Run writes PENDING only  
- [ ] Stop after current film; no rollback  
- [ ] Public Watch still requires approve  
