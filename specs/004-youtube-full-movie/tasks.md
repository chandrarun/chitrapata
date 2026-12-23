# Tasks: YouTube Full Movie Watch

**Input**: Design documents from `/specs/004-youtube-full-movie/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: Not requested in spec — omit automated test tasks; validate via `quickstart.md`

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Monorepo: `packages/database/`, `apps/api/`, `apps/web/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm feature docs and env readiness for YouTube full-movie work

- [X] T001 Verify `YOUTUBE_API_KEY` or `GOOGLE_CSE_API_KEY` (+ `GOOGLE_CSE_CX` for CSE fallback) documented for operators in `specs/004-youtube-full-movie/quickstart.md` and align notes with existing trailer backfill env usage in `packages/database/prisma/backfill-trailers.ts`
- [X] T002 [P] Confirm feature design files exist under `specs/004-youtube-full-movie/` (`plan.md`, `data-model.md`, `contracts/full-movie-api.md`, `research.md`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema and shared Video helpers that ALL stories need before public watch, discovery, or admin

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 Add `FULL_MOVIE` to `VideoType` enum and new `VideoReviewStatus` enum (`PENDING` | `APPROVED` | `REJECTED`) in `packages/database/prisma/schema.prisma`
- [X] T004 Extend `Video` model in `packages/database/prisma/schema.prisma` with `reviewStatus` (default `APPROVED` for backward-compatible trailer/teaser rows), optional `channelTitle` (String?), `durationSeconds` (Int?), `discoveredAt` (DateTime?), `reviewedAt` (DateTime?), `reviewNote` (String?), and index on `[movieId, type, reviewStatus]`
- [X] T005 Create and apply Prisma migration for Video full-movie fields under `packages/database/prisma/migrations/` then run `pnpm --filter @chitrapata/database generate`
- [X] T006 Add shared YouTube id parse/embed helpers (or reuse existing) in `packages/database/src/youtube/` and ensure `apps/api` / web can rely on consistent URL→id rules for full-movie links
- [X] T007 Update public `GET /api/movies/:slug` in `apps/api/src/routes/movies.ts` so `videos` include `FULL_MOVIE` only when `reviewStatus === APPROVED` (never return `PENDING`/`REJECTED` full movies to public clients)

**Checkpoint**: Foundation ready — user story implementation can begin

---

## Phase 3: User Story 1 - Watch full movie on the movie page (Priority: P1) 🎯 MVP

**Goal**: Visitors see **Watch full movie** on movie detail when an approved full-movie YouTube link exists, and play it in an in-app embed separate from trailer

**Independent Test**: Insert/approve one `Video` (`type=FULL_MOVIE`, `reviewStatus=APPROVED`) for a movie; open `/movies/{slug}`; confirm Watch full movie opens embed and close stops playback; movie without approved full movie shows no control

### Implementation for User Story 1

- [X] T008 [US1] Extend movie detail TypeScript types in `apps/web/src/pages/MovieDetailPage.tsx` to recognize `videos[].type === 'FULL_MOVIE'` and `reviewStatus` when present
- [X] T009 [US1] Derive approved full-movie video (first `FULL_MOVIE` with approved status / type) separately from trailer/teaser selection in `apps/web/src/pages/MovieDetailPage.tsx`
- [X] T010 [US1] Add **Watch full movie** CTA on `apps/web/src/pages/MovieDetailPage.tsx` shown only when an approved full-movie URL/id exists (hidden otherwise; keep trailer control distinct)
- [X] T011 [US1] Implement in-app YouTube embed modal for full movie on `apps/web/src/pages/MovieDetailPage.tsx` (or extract `apps/web/src/components/movies/FullMoviePlayer.tsx`) that loads `youtube.com/embed/{id}`, supports close, and stops playback on close/navigate
- [X] T012 [US1] Ensure mobile-friendly layout for Watch CTA + modal on `apps/web/src/pages/MovieDetailPage.tsx` / `FullMoviePlayer.tsx` (usable on narrow viewports; no permanent overlay after close)
- [X] T013 [US1] Handle unavailable/blocked embed gracefully on the movie page without crashing the rest of the page UI in `apps/web/src/pages/MovieDetailPage.tsx`

**Checkpoint**: User Story 1 fully functional with a manually seeded approved full-movie video

---

## Phase 4: User Story 2 - Discover and store full-movie links (Priority: P1)

**Goal**: Operator CLI searches YouTube for full-length matches and stores **PENDING** candidates with provenance (no auto-publish)

**Independent Test**: Run dry-run then apply with `--missing-only --limit=5`; confirm `PENDING` `FULL_MOVIE` rows created; public page still hides Watch full movie until approval

### Implementation for User Story 2

- [X] T014 [US2] Implement YouTube full-movie search + scoring in `packages/database/src/youtube/fullMovies.ts` (reward “full movie”/title/year/Kannada/official; penalize trailer/teaser/song/review/shorts; prefer duration ≥ ~60 minutes when available; never auto-approve)
- [X] T015 [US2] Create discovery CLI `packages/database/prisma/backfill-full-movies.ts` supporting `--dry-run`, `--missing-only`, `--limit=N`, `--year=YYYY` (mirror `backfill-trailers.ts` patterns)
- [X] T016 [US2] Wire CLI to create `Video` rows with `type=FULL_MOVIE`, `reviewStatus=PENDING`, set `url`/`thumbnailUrl`/`titleEn`/`channelTitle`/`durationSeconds`/`discoveredAt`, associated to correct `movieId`, and skip/respect existing `REJECTED` same URL where practical
- [X] T017 [US2] Enforce at most one discovery write strategy that does not create a second `APPROVED` full movie (candidates may coexist as `PENDING`) in `packages/database/prisma/backfill-full-movies.ts`
- [X] T018 [US2] Add npm script `backfill:full-movies` in `packages/database/package.json`
- [X] T019 [P] [US2] Optionally write run report to `docs/youtube-full-movie-backfill.json` from `packages/database/prisma/backfill-full-movies.ts`

**Checkpoint**: Discovery produces reviewable pending candidates only

---

## Phase 5: User Story 3 - Admin manage full-movie links (Priority: P2)

**Goal**: Admins add/replace/clear/approve/reject full-movie YouTube links from movie edit without waiting for discovery

**Independent Test**: As admin, paste valid YouTube full-movie URL → public Watch full movie appears; clear → control disappears; trailer remains separate

### Implementation for User Story 3

- [X] T020 [US3] Extend `PATCH /api/admin/movies/:slug` body in `apps/api/src/routes/admin.ts` with optional `fullMovieUrl` (string | null | `""`) and optional `fullMovieTitleEn` (max 200); validate YouTube id; empty/null clears approved full movie
- [X] T021 [US3] On admin save of `fullMovieUrl`, upsert one `Video` with `type=FULL_MOVIE`, `reviewStatus=APPROVED`, set `reviewedAt`, demote/remove other `APPROVED` `FULL_MOVIE` rows for that movie in `apps/api/src/routes/admin.ts`
- [X] T022 [P] [US3] Add `POST /api/admin/movies/:slug/full-movie/:videoId/approve` and `POST .../reject` in `apps/api/src/routes/admin.ts` (approve demotes other approved full movies; reject sets `REJECTED` + `reviewedAt`)
- [X] T023 [US3] Ensure `GET /api/admin/movies/:slug` includes pending/approved/rejected `FULL_MOVIE` videos for admin UI in `apps/api/src/routes/admin.ts`
- [X] T024 [US3] Add full-movie URL field (+ optional preview embed) on `apps/web/src/pages/admin/AdminMovieEditPage.tsx` parallel to trailer URL; save via PATCH `fullMovieUrl`
- [X] T025 [US3] Show pending discovery candidates on `apps/web/src/pages/admin/AdminMovieEditPage.tsx` with Approve/Reject actions calling admin endpoints
- [X] T026 [US3] Keep trailer and full-movie admin fields/actions visually and functionally separate on `apps/web/src/pages/admin/AdminMovieEditPage.tsx`

**Checkpoint**: Full loop — discover → approve → public watch; or paste → public watch

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Cross-story validation and docs

- [X] T027 [P] Update operator notes in `specs/004-youtube-full-movie/quickstart.md` if command flags or paths changed during implementation
- [X] T028 Run end-to-end validation scenarios from `specs/004-youtube-full-movie/quickstart.md` (manual admin path, discovery pending-only, negative cases)
- [X] T029 [P] Confirm public API never leaks `PENDING`/`REJECTED` full movies via `apps/api/src/routes/movies.ts` spot-check
- [X] T030 Verify trailer playback still works alongside Watch full movie on `apps/web/src/pages/MovieDetailPage.tsx`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** all user stories
- **User Story 1 (Phase 3)**: After Foundational — MVP public watch (seed approved video manually or via US3)
- **User Story 2 (Phase 4)**: After Foundational — can proceed in parallel with US1/US3; public visibility needs US1 + US3 approve
- **User Story 3 (Phase 5)**: After Foundational — enables paste/approve; recommended soon after US1 for operator-friendly MVP
- **Polish (Phase 6)**: After desired stories complete

### User Story Dependencies

- **US1 (P1)**: Independent given an approved `FULL_MOVIE` row exists
- **US2 (P1)**: Independent for creating `PENDING` rows; full publish path needs US3 approve + US1 UI
- **US3 (P2)**: Independent for paste/clear; integrates with US2 pending list and US1 public display

### Parallel Opportunities

- T001 and T002 in Setup
- After T007: US1 UI (T008–T013) can proceed while US2 search module (T014) starts
- T019 report writing parallel to script core once writes exist
- T022 approve/reject routes parallel to T024 admin form field once T020–T021 exist (coordinate on `admin.ts`)

---

## Parallel Example: User Story 1

```bash
# After foundational (T003–T007), implement US1 UI pieces:
Task: "Extend movie detail types for FULL_MOVIE in apps/web/src/pages/MovieDetailPage.tsx"
Task: "Add Watch full movie CTA + embed modal in apps/web/src/pages/MovieDetailPage.tsx"
```

## Parallel Example: User Story 2

```bash
Task: "Implement search/scoring in packages/database/src/youtube/fullMovies.ts"
# Then sequentially:
Task: "CLI backfill-full-movies.ts + package.json script"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Complete Phase 1 Setup
2. Complete Phase 2 Foundational (schema + public filter)
3. Complete Phase 3 US1 (Watch UI)
4. Seed one approved full-movie via Prisma/admin once US3 exists, or temporary DB insert
5. **STOP and VALIDATE** public watch

### Incremental Delivery

1. Setup + Foundational → schema live
2. US1 → public watch demo
3. US3 → admin paste/approve (strongly recommended next)
4. US2 → discovery backlog of pending candidates
5. Polish → quickstart checklist

### Suggested MVP Scope

**US1 + Foundational** (watch experience), plus **US3** for a practical way to approve links without raw SQL. Defer US2 discovery if needed for first demo.

---

## Notes

- [P] = different files / safe parallel
- No automated test tasks (not requested)
- Constraints from data-model: `url` MUST parse to YouTube id for `FULL_MOVIE`; at most one `APPROVED`+`FULL_MOVIE` per movie; public only `APPROVED`
- Commit after each task or logical group
