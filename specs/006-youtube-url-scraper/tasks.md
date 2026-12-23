# Tasks: YouTube URL Scraper — Intelligence Year Kickstart & Live Progress

**Input**: Design documents from `/specs/006-youtube-url-scraper/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Not requested — validate via `quickstart.md`

**Organization**: Browser discover/verify/PENDING CLI already exists. This task list delivers **progress/stop hooks in Python** and **Intelligence Center year-required kickstart with live UI** (User Story 4), plus residual CLI operator controls.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1–US4 map to spec user stories
- Include exact file paths in descriptions

## Path Conventions

- Python: `scripts/python/youtube_url_scraper/`
- Progress/stop/report: `docs/youtube-url-scraper-*.json` / `.stop`
- API: `apps/api/src/lib/youtubeScraperRunner.ts`, `apps/api/src/routes/intelligence.ts`
- UI: `apps/web/src/pages/admin/IntelligenceCenterPage.tsx`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Progress/stop artifact paths and docs ignore hygiene

- [X] T001 Confirm `docs/` is writable for progress/report files; add `docs/youtube-url-scraper.stop` and optionally `docs/youtube-url-scraper-progress.json` to `.gitignore` if local run artifacts should not be committed (keep report optional)
- [X] T002 [P] Document progress/stop file paths in `scripts/python/youtube_url_scraper/README.md` (point to quickstart + Intelligence year kickstart)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared progress module + CLI flags — blocks US1–US4 wiring

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 Create `scripts/python/youtube_url_scraper/progress.py` with helpers to write `docs/youtube-url-scraper-progress.json` fields per data-model (`runId`, `status`, `year`, `dryRun`, `index`, `total`, `currentMovie` `{id,titleEn,year}`, `phase`, `recentOutcomes` ≤10, `counters`, `updatedAt`) and to print `PROGRESS|{json}` stdout lines
- [X] T004 [P] Implement stop-file helpers in `scripts/python/youtube_url_scraper/progress.py`: `clear_stop_file`, `stop_requested` reading `docs/youtube-url-scraper.stop` (path overridable)
- [X] T005 Extend argparse in `scripts/python/youtube_url_scraper/scrape_full_movies.py` with `--run-id`, `--progress-file`, `--stop-file` (defaults per `contracts/youtube-url-scraper-cli.md`)
- [X] T006 Ensure single-flight metadata: on CLI start, clear previous stop file and initialize progress snapshot with `status=running`

**Checkpoint**: Progress/stop primitives ready for story wiring

---

## Phase 3: User Story 1 - Discover and verify (Priority: P1) — progress during scrape

**Goal**: While discovering/verifying each film, emit live progress (current title, phase, n of N) so Intelligence can show activity; skip when no full-movie match

**Independent Test**: `python scrape_full_movies.py --dry-run --year=YYYY --limit=3 --run-id=test` updates progress file each film; stdout contains `PROGRESS|` lines

### Implementation for User Story 1

- [X] T007 [US1] In `scripts/python/youtube_url_scraper/scrape_full_movies.py`, before each film set `phase=searching`, update `currentMovie` / `index` / `total` via `progress.py`
- [X] T008 [US1] After verify outcome, append to `recentOutcomes` with `verified|rejected|missing|blocked|failed` and update counters; keep `phase` accurate (`verifying` / `idle`)
- [X] T009 [US1] Between films, if `stop_requested()`, finalize progress `status=stopped`, write report with `stopped: true`, exit 0 without starting further films
- [X] T010 [US1] Confirm no-match / failed verification still **skips** (no invented URL) and continues unless stop requested (FR-014)

**Checkpoint**: CLI dry-run shows live progress file + cooperative stop

---

## Phase 4: User Story 2 - Update system with verified URLs (Priority: P1)

**Goal**: Apply mode still writes PENDING; progress shows `phase=writing`; dry-run never writes

**Independent Test**: Apply `--year=YYYY --limit=1` writes PENDING; Preview/dry-run writes 0; progress counters reflect `written`

### Implementation for User Story 2

- [X] T011 [US2] When not dry-run and verify passes, keep `insert_pending_full_movie` in `scripts/python/youtube_url_scraper/db.py` (`type='FULL_MOVIE'`, `reviewStatus='PENDING'`, `titleEn` max 200, hqdefault URL only); set progress `phase=writing` around the insert
- [X] T012 [US2] On write/skip-existing/skip-rejected, record outcome in `recentOutcomes` and counters in progress + final report (`stopped` field included when applicable) via `scripts/python/youtube_url_scraper/report.py`
- [X] T013 [US2] Never set `APPROVED` from scraper; document gated public Watch still in `scripts/python/youtube_url_scraper/README.md`

**Checkpoint**: Apply + progress counters correct; PENDING-only writes

---

## Phase 5: User Story 3 - Operator CLI controls (Priority: P2)

**Goal**: Year filter, optional limit, dry-run, headed, report with blocked/stopped

**Independent Test**: `--year` scopes films; omit limit processes all eligible for year; `--headed` still works; report includes `stopped` when stop file set mid-run

### Implementation for User Story 3

- [X] T014 [US3] Confirm `--year` / `--limit` / `--dry-run` / `--missing-only` / `--headed` behavior in `scripts/python/youtube_url_scraper/scrape_full_movies.py` matches contract (year optional for raw CLI; Intelligence will always pass year)
- [X] T015 [P] [US3] Extend `scripts/python/youtube_url_scraper/report.py` to persist `stopped`, `runId`, and progress-aligned counters (`blocked`, `headed`, samples)
- [X] T016 [US3] ASCII-safe summary stdout including blocked + stopped in `scripts/python/youtube_url_scraper/scrape_full_movies.py`

**Checkpoint**: CLI operator controls + report complete for Intelligence to consume

---

## Phase 6: User Story 4 - Intelligence year kickstart with live progress (Priority: P1) 🎯 MVP

**Goal**: Admin must enter year; Start spawns Python async; UI polls current film + n of N + recent outcomes; Run writes PENDING / Preview dry-run; Stop after current film

**Independent Test**: Quickstart §2–5 — year required, live progress, Preview no writes, Run PENDING, Stop keeps PENDING

### Implementation for User Story 4

- [X] T017 [US4] Refactor `apps/api/src/lib/youtubeScraperRunner.ts` to support **async start**: spawn Python with `--year`, optional `--limit`, `--dry-run`, `--run-id`, `--progress-file`, `--stop-file`; parse `PROGRESS|` lines; track single active run (pid, runId); reject concurrent starts
- [X] T018 [P] [US4] Add `getYoutubeScraperStatus()` and `requestYoutubeScraperStop()` in `apps/api/src/lib/youtubeScraperRunner.ts` reading/writing progress + stop files per data-model
- [X] T019 [US4] Change `POST /intelligence/run/youtube-scraper` in `apps/api/src/routes/intelligence.ts` to **require `year`** (400 if missing); start background run; return `{ runId, status:'running', year, dryRun, total? }` immediately (not wait for full batch)
- [X] T020 [P] [US4] Add `GET /intelligence/youtube-scraper/status` in `apps/api/src/routes/intelligence.ts` returning status payload from contract (`currentMovie`, `index`, `total`, `recentOutcomes`, `counters`, `report` when finished)
- [X] T021 [P] [US4] Add `POST /intelligence/youtube-scraper/stop` in `apps/api/src/routes/intelligence.ts` creating stop file; 404 if no active run
- [X] T022 [US4] Update `apps/web/src/pages/admin/IntelligenceCenterPage.tsx`: year **required** to enable Run/Preview; optional limit (blank = all eligible); remove “all years” kickstart path
- [X] T023 [US4] In `IntelligenceCenterPage.tsx`, after start poll `GET .../status` ~1.5s while `running`; show **current title**, **`index of total`**, and **short recent outcomes** list
- [X] T024 [US4] Add **Stop** button visible while running; call stop endpoint; show `stopped`/`completed`/`failed` final summary; disable Start while running (single-flight)

**Checkpoint**: Intelligence year kickstart matches FR-012–016 / SC-007–009

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T025 [P] Align `specs/006-youtube-url-scraper/quickstart.md` with implemented API paths and UI labels if drift appears
- [X] T026 Ensure `.gitignore` / docs cleanup so stop/progress files do not leak secrets; report may remain committed only if intentional
- [X] T027 Run quickstart validation: CLI progress dry-run; Intelligence Preview live UI; Run PENDING; Stop mid-batch
- [X] T028 [P] Update Intelligence panel copy in `IntelligenceCenterPage.tsx` to mention year-required + live progress + Stop

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup → Foundational** → blocks stories
- **US1** (progress in CLI loop) before **US4** (API/UI consume progress)
- **US2** apply counters can proceed with US1
- **US3** report fields parallelizable after T003
- **US4** depends on Foundational + US1 progress/stop behavior
- **Polish** after US4

### User Story Dependencies

- **US1**: Progress + stop in Python scrape loop
- **US2**: PENDING writes + writing phase in progress
- **US3**: CLI flags + report `stopped`
- **US4**: API async + UI live panel (**primary MVP for this increment**)

### Parallel Opportunities

- T001 / T002; T003 / T004; T015; T018 / T020 / T021 after T017 started; T025 / T028

---

## Parallel Example: User Story 4

```bash
Task: "Add GET /intelligence/youtube-scraper/status in apps/api/src/routes/intelligence.ts"
Task: "Add POST /intelligence/youtube-scraper/stop in apps/api/src/routes/intelligence.ts"
```

---

## Implementation Strategy

### MVP First (US4 path)

1. Setup + Foundational (progress.py + CLI flags)
2. US1 progress/stop in scrape loop
3. US4 async API + Intelligence UI live panel
4. **VALIDATE** quickstart year / live / Stop
5. Then US2/US3 polish if any gaps

### Incremental Delivery

1. Python progress/stop → observable from files  
2. API start/status/stop → curl-testable  
3. UI year + poll + Stop → operator-ready  

---

## Notes

- Browser Playwright discovery (prior implement) is assumed present — do not re-scaffold `browser.py`
- No automated test tasks (not requested)
- Never auto-approve; Stop does not roll back PENDING
- Suggested next command: `/speckit-implement`
