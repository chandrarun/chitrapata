# Tasks: Full Movie Link Agent

**Input**: Design documents from `/specs/005-full-movie-agent/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Not requested in spec — omit automated test tasks; validate via `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Monorepo: `packages/intelligence/`, `packages/database/`, `apps/api/`, `apps/web/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm 004 prerequisites and design docs for the agent feature

- [X] T001 Verify `YOUTUBE_API_KEY` or `GOOGLE_CSE_API_KEY` (+ `GOOGLE_CSE_CX`) and `DATABASE_URL` are documented for operators in `specs/005-full-movie-agent/quickstart.md` and align with `.env.example`
- [X] T002 [P] Confirm design artifacts exist under `specs/005-full-movie-agent/` (`plan.md`, `research.md`, `data-model.md`, `contracts/full-movie-agent-cli.md`, `quickstart.md`)
- [X] T003 [P] Confirm 004 schema prerequisites exist: `VideoType.FULL_MOVIE`, `VideoReviewStatus` (`PENDING` | `APPROVED` | `REJECTED`), and Video provenance fields in `packages/database/prisma/schema.prisma`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Wire YouTube search reuse into intelligence and establish agent types — blocks all stories

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T004 Confirm `searchYoutubeFullMovie`, `hasYoutubeSearch`, `youtubeThumbUrl`, and scoring live in `packages/database/src/youtube/fullMovies.ts` and are usable by intelligence (export from `packages/database/src/index.ts` and/or add workspace dependency / import path in `packages/intelligence/package.json` as needed)
- [X] T005 Define `FullMovieAgentOptions` (`dryRun?`, `missingOnly?`, `limit?`, `year?`) and `FullMovieAgentStats` (`found`, `missing`, `failed`, `written`, `skippedRejected`, `skippedExisting`, `stoppedForQuota`, `errors`) types in `packages/intelligence/src/agent/fullMovieRunner.ts`
- [X] T006 Export `runFullMovieAgent` (and types) from `packages/intelligence/src/index.ts` once the runner module exists

**Checkpoint**: Foundation ready — agent runner + CLI stories can proceed

---

## Phase 3: User Story 1 - Agent finds and updates full-movie links (Priority: P1) 🎯 MVP

**Goal**: Operator runs the Full Movie Agent; it searches YouTube and writes `FULL_MOVIE` + `PENDING` Video rows for eligible catalogue films without auto-publishing

**Independent Test**: Run apply with `--missing-only --limit=5`; confirm PENDING rows created for hits; public movie page still hides Watch full movie

### Implementation for User Story 1

- [X] T007 [US1] Implement movie selection in `packages/intelligence/src/agent/fullMovieRunner.ts`: Kannada cinema films; default missing-only = no `FULL_MOVIE` with `reviewStatus` in (`APPROVED`, `PENDING`); honor `year` and `limit`
- [X] T008 [US1] Implement per-film search loop in `packages/intelligence/src/agent/fullMovieRunner.ts` calling `searchYoutubeFullMovie`, pacing ~250ms, catching `YOUTUBE_QUOTA` to set `stoppedForQuota` and break
- [X] T009 [US1] Implement PENDING write rules in `packages/intelligence/src/agent/fullMovieRunner.ts`: create `Video` with `type=FULL_MOVIE`, `reviewStatus=PENDING`, set `url` / `titleEn` / `thumbnailUrl` / `channelTitle` / `durationSeconds` / `discoveredAt`; never set `APPROVED`; skip same `url` if existing `REJECTED` (`skippedRejected`) or `PENDING`/`APPROVED` (`skippedExisting`)
- [X] T010 [US1] Create CLI entry `packages/intelligence/src/scripts/ingest-full-movies.ts` parsing `--dry-run`, `--missing-only`, `--refresh`, `--limit=N`, `--year=YYYY`, loading dotenv, calling `runFullMovieAgent`
- [X] T011 [US1] Add npm script `ingest:full-movies` in `packages/intelligence/package.json` pointing at `tsx src/scripts/ingest-full-movies.ts`
- [X] T012 [US1] Ensure dry-run path in `packages/intelligence/src/agent/fullMovieRunner.ts` and CLI performs search/logging with **zero** Video writes (`written` stays 0)

**Checkpoint**: User Story 1 — agent pull + PENDING update works via CLI

---

## Phase 4: User Story 2 - Operator reviews agent updates before publish (Priority: P1)

**Goal**: Pending candidates from the agent are reviewable in existing admin; approve unlocks public Watch; reject stays hidden and is not re-created by the agent

**Independent Test**: After agent writes PENDING, approve one film in admin → public Watch appears; reject another → re-run agent does not recreate that URL as PENDING

### Implementation for User Story 2

- [X] T013 [US2] Verify `GET /api/admin/movies/:slug` returns PENDING/APPROVED/REJECTED `FULL_MOVIE` videos in `apps/api/src/routes/admin.ts` (fix if select omits review fields)
- [X] T014 [P] [US2] Verify `POST /api/admin/movies/:slug/full-movie/:videoId/approve` and `.../reject` exist and behave per 004 contract in `apps/api/src/routes/admin.ts`
- [X] T015 [P] [US2] Verify `apps/web/src/pages/admin/AdminMovieEditPage.tsx` shows pending candidates with Approve/Reject actions wired to those endpoints
- [X] T016 [US2] Verify public `GET /api/movies/:slug` in `apps/api/src/routes/movies.ts` never returns `PENDING`/`REJECTED` `FULL_MOVIE` (filter `reviewStatus === APPROVED` only)
- [X] T017 [US2] Confirm agent skip-rejected rule in `packages/intelligence/src/agent/fullMovieRunner.ts` matches data-model: same movieId+url with `REJECTED` → do not create new PENDING

**Checkpoint**: Full loop discover → approve → public watch; reject stays blocked

---

## Phase 5: User Story 3 - Controlled batch runs and reporting (Priority: P2)

**Goal**: Dry-run, limit, year filters, and a concise JSON run report for operators

**Independent Test**: Dry-run `--limit=5` writes report with `written: 0`; apply with `--year` + `--limit` respects filters; report counters match stdout

### Implementation for User Story 3

- [X] T018 [US3] Persist run report JSON to `docs/youtube-full-movie-agent.json` from `packages/intelligence/src/scripts/ingest-full-movies.ts` with fields from contract (`at`, `source`, `dryRun`, `missingOnly`, `year`, counters, `sampleHits`, `sampleMissing`, `stoppedForQuota`)
- [X] T019 [US3] Ensure CLI honors `--limit=N` and `--year=YYYY` end-to-end in `packages/intelligence/src/scripts/ingest-full-movies.ts` + runner selection query
- [X] T020 [US3] Print human-readable summary (found/missing/failed/written/skipped*/quota) in `packages/intelligence/src/scripts/ingest-full-movies.ts` matching report counters
- [X] T021 [P] [US3] Optionally thin-wrap `packages/database/prisma/backfill-full-movies.ts` to delegate to `runFullMovieAgent` (or document intelligence CLI as canonical in script header) so `backfill:full-movies` stays compatible

**Checkpoint**: Operators can safely preview and scope batches with a durable report

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Docs alignment and quickstart validation

- [X] T022 [P] Update `specs/005-full-movie-agent/quickstart.md` if final script name/flags or report path differ from contracts
- [X] T023 [P] Align `.env.example` note for full-movie agent / `ingest:full-movies` if missing
- [X] T024 Run end-to-end validation from `specs/005-full-movie-agent/quickstart.md` (dry-run → apply → admin approve/reject → public watch)
- [X] T025 Confirm missing-only never overwrites APPROVED full-movie rows during agent runs in `packages/intelligence/src/agent/fullMovieRunner.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories
- **User Story 1 (Phase 3)**: After Foundational — MVP agent pull + PENDING writes
- **User Story 2 (Phase 4)**: After Foundational — mostly verify 004 admin/public; depends on US1 for live PENDING data to review
- **User Story 3 (Phase 5)**: After US1 CLI exists — report/flags polish; can overlap late US1
- **Polish (Phase 6)**: After desired stories complete

### User Story Dependencies

- **US1 (P1)**: Independent after foundation — delivers agent value alone
- **US2 (P1)**: Uses existing admin/public from 004; independently testable once PENDING rows exist (from US1 or manual seed)
- **US3 (P2)**: Extends US1 CLI with report/limits (partially overlapping T010–T012)

### Parallel Opportunities

- T001–T003 in Setup
- T013–T016 verification tasks in US2 (different files)
- T021, T022, T023 polish docs/alias in parallel after core agent works

---

## Parallel Example: User Story 1

```bash
# After foundation types exist:
Task: "Implement movie selection + search loop in packages/intelligence/src/agent/fullMovieRunner.ts"
Task: "Add ingest:full-movies script in packages/intelligence/package.json"  # after CLI file exists
```

## Parallel Example: User Story 2

```bash
Task: "Verify admin approve/reject in apps/api/src/routes/admin.ts"
Task: "Verify AdminMovieEditPage pending UI in apps/web/src/pages/admin/AdminMovieEditPage.tsx"
Task: "Verify public movies filter in apps/api/src/routes/movies.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Complete Phase 1 Setup
2. Complete Phase 2 Foundational (import path + agent types)
3. Complete Phase 3 US1 (`runFullMovieAgent` + `ingest:full-movies`)
4. **STOP and VALIDATE** dry-run + PENDING writes
5. Then US2 verify review loop; US3 report polish

### Incremental Delivery

1. Setup + Foundational → reusable YouTube + agent types
2. US1 → operator can pull/update PENDING links
3. US2 → confirm approve path to public Watch
4. US3 → dry-run report + batch controls
5. Polish → quickstart checklist

### Suggested MVP Scope

**US1 only** (agent finds + updates PENDING). US2 is mostly verification of 004. US3 report/flags strongly recommended before large catalogue runs.

---

## Notes

- [P] = different files / safe parallel
- No automated test tasks (not requested)
- Constraints from data-model: agent writes PENDING only; skip REJECTED same URL; missing-only skips APPROVED/PENDING films; public only APPROVED
- Prefer single write path: intelligence agent canonical; database `backfill:full-movies` as thin alias (T021)
- Commit after each task or logical group
