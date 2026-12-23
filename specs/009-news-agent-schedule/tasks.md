# Tasks: News Agent 10-Minute Schedule

**Input**: Design documents from `/specs/009-news-agent-schedule/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included â€” FR-018 plus post-analyze coverage for SC-002 (fake timers), auth 401/403, health when misconfigured, zero-source finalize, and `NewsAgentStats` counter mapping (`newEvents`/`updatedEvents`/`newConfirmations` = 0).

**Organization**: Tasks grouped by user story for independent delivery.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no incomplete-task dependencies)
- **[Story]**: `[US1]`â€¦`[US4]` for user-story phases only
- Include exact file paths in descriptions

## Path Conventions

Monorepo: `apps/api/src/`, `packages/intelligence/src/`, `packages/database/prisma/`, `.env.example`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Document env and scaffold modules from the plan without changing runtime behavior yet

- [x] T001 Add `NEWS_AGENT_ENABLED=true`, `NEWS_AGENT_RUN_ON_START=true`, and `NEWS_AGENT_INTERVAL_MINUTES=10` to `.env.example` with comments matching `specs/009-news-agent-schedule/quickstart.md`
- [x] T002 [P] Create stub modules `packages/intelligence/src/agent/newsAgentLog.ts`, `packages/intelligence/src/agent/newsAgentLock.ts`, and `packages/intelligence/src/agent/newsScheduler.ts` per plan structure
- [x] T003 [P] Confirm wrap targets only (no second agent): `packages/intelligence/src/agent/newsRunner.ts`, `apps/api/src/main.ts`, `apps/api/src/routes/intelligence.ts`, `apps/api/src/routes/news.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Two Prisma models, logger, Postgres lock, and env validation shared by all stories

**âš ï¸ CRITICAL**: No user story work until this phase completes

- [x] T004 Add Prisma enums `NewsAgentTriggerType` (`STARTUP` | `SCHEDULED` | `MANUAL`) and `NewsAgentRunStatus` (`RUNNING` | `SUCCESS` | `PARTIAL_SUCCESS` | `FAILED` | `SKIPPED`) plus model `NewsAgentRun` with fields from `specs/009-news-agent-schedule/data-model.md` (`sourceResults` Json; UTC timestamps; counters default 0 including `newEvents`/`updatedEvents`/`newConfirmations`; `errorSummary` Text?; `SKIPPED` must set `completedAt` immediately and never linger as `RUNNING`) in `packages/database/prisma/schema.prisma`
- [x] T005 [P] Add **new** Prisma model `NewsAgentLock` with fixed PK (e.g. `news-agent`), optional `holderRunId`/`holderProcessId`, `acquiredAt`, `expiresAt` (stale when `now > expiresAt`), `updatedAt`, recommended TTL default **45 minutes** (not the schedule interval) in `packages/database/prisma/schema.prisma`
- [x] T006 Create and apply Prisma migration for **both** `NewsAgentRun` and `NewsAgentLock` under `packages/database/prisma/migrations/`
- [x] T007 [P] Implement `newsAgentLog(event, fields)` in `packages/intelligence/src/agent/newsAgentLog.ts` as `[NEWS_AGENT] [ISO-UTC] EVENT`; always include `runId` when known; never log article bodies, secrets, or sensitive headers; emit `RETRY`/`RETRY_EXHAUSTED` only when a real retry occurs (do not fabricate)
- [x] T008 Implement acquire/release/stale-reclaim in `packages/intelligence/src/agent/newsAgentLock.ts` using Prisma `NewsAgentLock` (conditional acquire; reclaim expired -> log `LOCK_STALE_RECLAIMED`; process-local guard; release in `finally`)
- [x] T009 Implement env parse/validate in `packages/intelligence/src/agent/newsScheduler.ts` for `NEWS_AGENT_ENABLED`, `NEWS_AGENT_RUN_ON_START`, `NEWS_AGENT_INTERVAL_MINUTES`; when enabled but interval missing/invalid -> disable agent, log `CONFIG_INVALID`, **no silent fallback**, **do not crash process**
- [x] T010 Export lock/scheduler/log helpers from `packages/intelligence/src/index.ts` for API use

**Checkpoint**: Schema migrated; logger/lock/config ready

---

## Phase 3: User Story 1 â€” Fresh news every 10 minutes (Priority: P1) ðŸŽ¯ MVP

**Goal**: Existing agent runs immediately after DB connect when enabled with run-on-start, then every configured interval (target 10) from the API only; single scheduler; skip-on-lock (no catch-up)

**Independent Test**: Interval 10; first sync â‰¤~30s after boot; one scheduler on reload; overlapping tick skips without concurrent work; next fire â‰ˆ interval (fake timers)

### Tests for User Story 1

> Write tests first; ensure they fail before implementation

- [x] T011 [P] [US1] Unit tests for interval validation and accepting `NEWS_AGENT_INTERVAL_MINUTES=10` in `packages/intelligence/src/agent/newsScheduler.test.ts`
- [x] T012 [P] [US1] Unit tests that `scheduleNewsAgentRuns` registers at most once (hot-reload / double-call guard) in `packages/intelligence/src/agent/newsScheduler.test.ts`
- [x] T013 [P] [US1] Fake-timer tests for SC-002: next scheduled fire â‰ˆ `intervalMinutes * 60_000` ms (Â±30s tolerance in ms) in `packages/intelligence/src/agent/newsScheduler.test.ts`
- [x] T014 [P] [US1] Unit/integration tests that a tick while lock is held skips (no second pipeline) in `packages/intelligence/src/agent/newsScheduler.test.ts` or `packages/intelligence/src/agent/newsAgentLock.test.ts`

### Implementation for User Story 1

- [x] T015 [US1] Implement `scheduleNewsAgentRuns(prisma)` in `packages/intelligence/src/agent/newsScheduler.ts`: module-level â€œalready scheduledâ€ guard; `setInterval` from validated `intervalMinutes * 60_000`; track `nextRunAt`; expose getters for enabled/interval/nextRunAt/running/`configError`
- [x] T016 [US1] Implement scheduled tick: acquire via `newsAgentLock.ts`; invoke existing `runNewsAgent` from `packages/intelligence/src/agent/newsRunner.ts` only when acquired; on busy create terminal `SKIPPED` `NewsAgentRun` (`triggerType=SCHEDULED`, `completedAt` set) and return (no deferral)
- [x] T017 [US1] When `NEWS_AGENT_RUN_ON_START=true` and enabled, start first sync immediately after schedule init with `triggerType=STARTUP` (do not wait a full interval)
- [x] T018 [US1] Wire `scheduleNewsAgentRuns(prisma)` into `apps/api/src/main.ts` **after** `prisma.$connect()` (alongside existing intelligence scheduler; do not replace it); never schedule from React/browser
- [x] T019 [US1] Log `SCHEDULER_STARTED` with configured interval via `newsAgentLog.ts` on successful single registration

**Checkpoint**: US1 MVP â€” startup + schedule + skip-on-busy

---

## Phase 4: User Story 2 â€” Every run leaves an auditable record (Priority: P1)

**Goal**: Every STARTUP/SCHEDULED/MANUAL attempt persists `NewsAgentRun` with RUNNINGâ†’terminal lifecycle, mapped counters, per-source results, and structured logs; never SUCCESS when sources failed

**Independent Test**: RUNNING then terminal row; mixed failures â†’ `PARTIAL_SUCCESS`; lock skip â†’ durable `SKIPPED`; exception â†’ `FAILED`; zero sources still finalizes with zeros

### Tests for User Story 2

- [x] T020 [P] [US2] Tests that each started run creates a persistent record reaching a terminal status (`SUCCESS` | `PARTIAL_SUCCESS` | `FAILED` | `SKIPPED`) in `packages/intelligence/src/agent/newsRunner.test.ts`
- [x] T021 [P] [US2] Tests that source errors appear in `sourceResults`/`errorSummary` and status is never `SUCCESS` when any attempted source failed in `packages/intelligence/src/agent/newsRunner.test.ts`
- [x] T022 [P] [US2] Tests that lock-skipped attempts persist `SKIPPED` with UTC `startedAt`/`completedAt` in `packages/intelligence/src/agent/newsAgentLock.test.ts` or `newsRunner.test.ts`
- [x] T023 [P] [US2] Tests that zero sources / empty discovery still finalizes a terminal run with accurate zero/skip totals in `packages/intelligence/src/agent/newsRunner.test.ts`

### Implementation for User Story 2

- [x] T024 [US2] Wrap execution in `packages/intelligence/src/agent/newsRunner.ts` (or `executeNewsAgentRun` helper in the same package) to create `NewsAgentRun` with status `RUNNING`, `runId`, `triggerType`, `startedAt` UTC before work
- [x] T025 [US2] On completion, update the same row with `completedAt`, `durationMs`, counters mapped per `research.md` (`sourcesAttempted`â†`sourcesCollected`; `itemsDiscovered`â†`fetched`; `itemsProcessed`â†`extracted`; `newArticles`â†`created`; `duplicates`â†`duplicates`; `rejected`â†`rejectedSource`; **`newEvents`/`updatedEvents`/`newConfirmations` = 0**; `sourcesSucceeded`/`sourcesFailed` from `sourceResults`), `sourceResults[]` fields (`sourceName`, `status`, `startedAt`, `completedAt`, `itemsFetched`, `itemsProcessed`, `errorMessage` sanitized), and status: all okâ†’`SUCCESS`; mixâ†’`PARTIAL_SUCCESS`; all fail/fatalâ†’`FAILED`
- [x] T026 [US2] In `finally`, finalize RUNNINGâ†’`FAILED` when possible on unexpected exceptions; always release lock via `newsAgentLock.ts`
- [x] T027 [US2] Emit `RUN_STARTED`, `SOURCE_COMPLETED`, `SOURCE_FAILED`, `RUN_COMPLETED`, `RUN_SKIPPED` (and `RETRY`/`RETRY_EXHAUSTED` only if real retries exist) via `newsAgentLog.ts` including `runId`
- [x] T028 [US2] Route existing manual triggers through the same lock + run-record path in `apps/api/src/routes/intelligence.ts` (`POST /api/intelligence/run/news`) and `apps/api/src/routes/news.ts` (`POST /api/news/ingest`) with `triggerType=MANUAL`; on lock busy persist `SKIPPED` and return HTTP `409` (no new manual endpoint)
- [x] T029 [US2] Preserve existing duplicate detection in `newsRunner.ts` so restart/re-run does not create duplicate articles for identical source items (FR-017)

**Checkpoint**: US2 â€” durable audit + MANUAL path lock-safe

---

## Phase 5: User Story 3 â€” Operators see live agent health (Priority: P2)

**Goal**: Authenticated admin status API reports enabled/running/interval/last run/next run/summary and default **25** recent runs from live scheduler + DB

**Independent Test**: Admin `GET` matches DB + scheduler; unauthenticated â†’ 401/403; default history â‰¤ 25

### Tests for User Story 3

- [x] T030 [P] [US3] Contract/unit tests for status payload (`enabled`, `running`, `intervalMinutes`, last-run fields, `summary`, `recentRuns` default 25, event counters 0) in `packages/intelligence/src/agent/newsAgentStatus.test.ts` per `specs/009-news-agent-schedule/contracts/news-agent-status-api.md`
- [x] T031 [P] [US3] Test that status fields match latest persisted run + live running flag in `packages/intelligence/src/agent/newsAgentStatus.test.ts`
- [x] T032 [P] [US3] Test unauthenticated/unauthorized access to `GET /api/admin/news-agent/status` returns `401` or `403` (API route test under `apps/api/` or intelligence status auth contract note with handler-level check documented in `apps/api/src/routes/adminNewsAgent.ts` tests if present)

### Implementation for User Story 3

- [x] T033 [US3] Implement `getNewsAgentStatus(prisma, { limit?: number })` in `packages/intelligence/src/agent/newsScheduler.ts` (or `newsAgentStatus.ts`): env/scheduler state, lock/`running`, last terminal run summary, `nextRunAt`, `configError`, `recentRuns` by `startedAt` desc with default **limit=25** clamped to `[1, 50]`; export from `packages/intelligence/src/index.ts`
- [x] T034 [US3] Create `apps/api/src/routes/adminNewsAgent.ts` with `GET /status` returning `{ data: â€¦ }` per contract (live values only)
- [x] T035 [US3] Mount router at `/api/admin/news-agent` with `requireAdmin` in `apps/api/src/main.ts` (mirror `/api/admin/filmmaking`); do not expose ops details on public intelligence GETs

**Checkpoint**: US3 â€” admin status API usable

---

## Phase 6: User Story 4 â€” Failures do not take down the site (Priority: P2)

**Goal**: Misconfiguration, sync failures, stale locks, and temporary DB issues keep the API serving; agent recovers or stays safely disabled

**Independent Test**: Invalid interval â†’ API up, agent disabled, config error; stale lock reclaimed; `/api/health` still OK; source failure does not crash process

### Tests for User Story 4

- [x] T036 [P] [US4] Tests that missing/invalid `NEWS_AGENT_INTERVAL_MINUTES` with agent enabled disables scheduling without throwing from boot helpers in `packages/intelligence/src/agent/newsScheduler.test.ts`
- [x] T037 [P] [US4] Tests that expired `NewsAgentLock` is reclaimed and a subsequent run can proceed in `packages/intelligence/src/agent/newsAgentLock.test.ts`
- [x] T038 [P] [US4] Regression test that re-running after completed ingest does not inflate duplicate article counts for identical items in `packages/intelligence/src/agent/newsRunner.test.ts` (FR-017 / SC-007)
- [x] T039 [P] [US4] Test or quickstart-backed assertion that `GET /api/health` remains successful when news agent is disabled or misconfigured (SC-008) â€” implement as API smoke in `apps/api/` test helper or document automated check in polish if no API test harness exists yet

### Implementation for User Story 4

- [x] T040 [US4] Ensure `apps/api/src/main.ts` boot continues (`app.listen` / health) when news agent is disabled or misconfigured; catch/log scheduled-run failures without crashing the process
- [x] T041 [US4] Verify stale-lock reclaim in `packages/intelligence/src/agent/newsAgentLock.ts` logs `LOCK_STALE_RECLAIMED` and does not leave the agent permanently stuck after a crash
- [x] T042 [US4] On temporary Prisma/DB failure during a tick, log and exit that tick safely; never mark SUCCESS when sources failed (`newsRunner.ts` status mapping)
- [x] T043 [US4] Surface `configError` / `enabled=false` on status via `getNewsAgentStatus` when misconfigured

**Checkpoint**: US4 â€” failure isolation verified

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: FR-018 verification and packaging

- [x] T044 [P] Run `pnpm test:intelligence` (fix failures) covering FR-018: interval 10, startup first run, single scheduler, SC-002 fake timers, persistent status, source errors, overlapâ†’SKIPPED, status consistency, auth denial, restart dedupe
- [x] T045 [P] Typecheck/build touched packages (`@chitrapata/intelligence`, `@chitrapata/api`, `@chitrapata/database`) per repo scripts
- [x] T046 Walk `specs/009-news-agent-schedule/quickstart.md` scenarios (including health + stale lock); note deploy steps: set three env vars + migrate + restart
- [x] T047 [P] Grep for accidental second news scheduler or MongoDB usage and remove if introduced; keep single registration in `apps/api/src/main.ts` / `newsScheduler.ts`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately
- **Foundational (Phase 2)**: After Setup â€” **BLOCKS** all stories
- **US1 (Phase 3)**: After Foundational â€” MVP schedule
- **US2 (Phase 4)**: After Foundational; builds on US1 entry points (same lock + `NewsAgentRun`)
- **US3 (Phase 5)**: After Foundational; best after US1+US2 for real history
- **US4 (Phase 6)**: After Foundational; hardens US1â€“US3
- **Polish (Phase 7)**: After desired stories

### User Story Dependencies

- **US1 (P1)**: After Phase 2
- **US2 (P1)**: After Phase 2; coordinate on `newsRunner.ts` with US1
- **US3 (P2)**: After Phase 2; needs run model from Phase 2
- **US4 (P2)**: After Phase 2

### Parallel Opportunities

- T002â€“T003, T004â€“T005, T007 setup/foundation [P]
- US1 tests T011â€“T014 [P]; US2 tests T020â€“T023 [P]; US3 tests T030â€“T032 [P]; US4 tests T036â€“T039 [P]
- Polish T044â€“T045, T047 [P]

---

## Parallel Example: User Story 1

```bash
Task: "T011 interval validation in packages/intelligence/src/agent/newsScheduler.test.ts"
Task: "T012 single-scheduler guard in packages/intelligence/src/agent/newsScheduler.test.ts"
Task: "T013 SC-002 fake timers in packages/intelligence/src/agent/newsScheduler.test.ts"
Task: "T014 skip-on-lock in packages/intelligence/src/agent/newsAgentLock.test.ts"
# Then T015â†’T019 sequentially
```

## Parallel Example: User Story 2

```bash
Task: "T020 terminal persistence in packages/intelligence/src/agent/newsRunner.test.ts"
Task: "T021 PARTIAL_SUCCESS / source errors in packages/intelligence/src/agent/newsRunner.test.ts"
Task: "T022 SKIPPED persistence in packages/intelligence/src/agent/newsAgentLock.test.ts"
Task: "T023 zero-source finalize in packages/intelligence/src/agent/newsRunner.test.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup  
2. Phase 2 Foundational (both models + lock + logger + config)  
3. Phase 3 US1 schedule + `main.ts`  
4. **STOP**: validate startup + 10-minute interval + single scheduler + skip-on-lock  

### Incremental Delivery

1. Foundation â†’ US1 (schedule) â†’ US2 (audit) â†’ US3 (status) â†’ US4 (safety) â†’ Polish  

### Parallel Team Strategy

After Foundational: Dev A US1, Dev B US2 (coordinate `newsRunner.ts`), Dev C US3; then US4 + polish.

---

## Notes

- Lock is a **new** Postgres `NewsAgentLock` â€” do not assume Redis/Mongo or a pre-existing news lock
- Do **not** add a second news agent, MongoDB store, or new manual â€œrun nowâ€ endpoint
- Clarifications: skip (no defer); always persist SKIPPED; invalid interval disables agent only; history default 25
- Event/confirmation counters stay **0** this feature
- Suggested MVP: **Phases 1â€“3 (US1)** after Foundational
- Format: all tasks use `- [ ]`, Task ID, optional `[P]`/`[USn]`, and file paths
