# Tasks: Agent Catalogue Update Notifications

**Input**: Design documents from `/specs/011-agent-notifications/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included — SC-010 and the original feature brief require automated coverage for create-once notify, meaningful update, no-op, duplicates, failed writes, emit recovery, unread/mark-read/mark-all, auth, and dedupe under concurrency/retry.

**Organization**: Tasks grouped by user story for independent delivery.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no incomplete-task dependencies)
- **[Story]**: `[US1]`…`[US4]` for user-story phases only
- Include exact file paths in descriptions

## Path Conventions

Monorepo: `packages/database/prisma/`, `packages/intelligence/src/`, `apps/api/src/`, `apps/web/src/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Scaffold notification module paths and confirm integration points (no second scheduler)

- [x] T001 Confirm News Agent remains the only scheduled agent path in `apps/api/src/main.ts` and `packages/intelligence/src/agent/newsScheduler.ts` (no new notification cron)
- [x] T002 [P] Create stub module files `packages/intelligence/src/notifications/categories.ts` and `packages/intelligence/src/notifications/emit.ts` exporting category constants and placeholder `emitNotification` / `buildDedupeKey` signatures per plan
- [x] T003 [P] Inventory admin auth + Header search placement in `apps/api/src/middleware/auth.ts`, `apps/web/src/stores/authStore.ts`, and `apps/web/src/components/layout/Header.tsx` for bell mounting beside search

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, idempotent emit helper, outbox, and route mount required by all stories

**⚠️ CRITICAL**: Complete before US1–US4 implementation

- [x] T004 Add Prisma enums `NotificationType` (`NEW_MOVIE` | `MOVIE_DETAILS_UPDATED` | `CAST_CREW_UPDATED` | `RELEASE_DATE_UPDATED` | `TRAILER_POSTER_RELEASED` | `THEATRICAL_RELEASE_UPDATED` | `OTT_RELEASE_UPDATED` | `IMPORTANT_CINEMA_NEWS`) and `NotificationEntityType` (`MOVIE` | `PERSON` | `NEWS` | `EVENT`) in `packages/database/prisma/schema.prisma` per `data-model.md`
- [x] T005 [P] Add `Notification` model in `packages/database/prisma/schema.prisma` with required fields `type`, `title`, `message`, `entityType`, `entityId`, `deduplicationKey` (unique), `createdAt`; optional `entitySlug`, `imageUrl`, `sourceUrl`, `sourceName`, `verificationStatus`, `metadata` (Json), `newsAgentRunId`; indexes on `createdAt`, `(entityType, entityId)`
- [x] T006 [P] Add `NotificationRead` model in `packages/database/prisma/schema.prisma` with `notificationId`, `adminUserId`, `readAt` (default now) and unique `(notificationId, adminUserId)`
- [x] T007 [P] Add `NotificationOutbox` model in `packages/database/prisma/schema.prisma` with unique `deduplicationKey`, `payload` Json, `attempts` Int default 0, `lastError` String?, `createdAt`, `processedAt` DateTime?
- [x] T008 Add `NewsAgentRun` Int counters default 0: `notificationsCreated`, `notificationsSkipped`, `notificationsFailed` in `packages/database/prisma/schema.prisma`
- [x] T009 Create and apply Prisma migration under `packages/database/prisma/migrations/` for T004–T008 (stop API first on Windows if Prisma generate EPERM)
- [x] T010 Implement idempotent `emitNotification` in `packages/intelligence/src/notifications/emit.ts`: unique `deduplicationKey` insert; on unique violation treat as skip; on failure write `NotificationOutbox` and do not throw to caller; never invent confirmed verification labels
- [x] T011 [P] Implement dedupe key builders and category helpers in `packages/intelligence/src/notifications/categories.ts` (e.g. `NEW_MOVIE:{movieId}`, `IMPORTANT_CINEMA_NEWS:{newsArticleId}`)
- [x] T012 [P] Implement `drainNotificationOutbox` best-effort helper in `packages/intelligence/src/notifications/emit.ts` (piggyback only; no new scheduler)
- [x] T013 Export notification helpers from `packages/intelligence/src/index.ts`
- [x] T014 Create `apps/api/src/routes/notifications.ts` router stub and mount under `requireAdmin` at `/api/admin/notifications` in `apps/api/src/main.ts`

**Checkpoint**: Schema migrated; emit/outbox helpers ready; admin route mounted

---

## Phase 3: User Story 1 — Toolbar notifications for admins (Priority: P1) 🎯 MVP

**Goal**: Signed-in admin sees bell beside search with unread badge, opens accessible popover, lists notifications newest-first, opens entity link, marks that item read; unauthenticated users cannot access APIs

**Independent Test**: Approve a pending movie → `NEW_MOVIE` appears; admin sees badge; open item → navigates and unread decreases; signed-out unread-count → 401

### Tests for User Story 1

- [x] T015 [P] [US1] Unit tests for `NEW_MOVIE` emit-once on PUBLIC transition helper / dedupe key in `packages/intelligence/src/notifications/emit.test.ts`
- [x] T016 [P] [US1] Auth/ownership tests documenting that notification list/unread/mark-read require admin session (no client-supplied admin id) in `packages/intelligence/src/notifications/emit.test.ts` or `apps/api` test harness if available

### Implementation for User Story 1

- [x] T017 [US1] Implement `GET /api/admin/notifications` (paginated, newest first, `read`/`readAt` for `req.admin.id`, optional `unreadOnly`) in `apps/api/src/routes/notifications.ts` per `contracts/notifications-api.md`
- [x] T018 [US1] Implement `GET /api/admin/notifications/unread-count` returning `{ unreadCount }` in `apps/api/src/routes/notifications.ts`
- [x] T019 [US1] Implement `PATCH /api/admin/notifications/:id/read` upserting `NotificationRead` for session admin only in `apps/api/src/routes/notifications.ts`
- [x] T020 [US1] On successful `POST /api/admin/movies/:idOrSlug/publication` approve (`PENDING_REVIEW` → `PUBLIC`) in `apps/api/src/routes/admin.ts`, call `emitNotification` for `NEW_MOVIE` only (never on pending create or reject); swallow emit errors
- [x] T021 [P] [US1] Create `apps/web/src/components/notifications/NotificationBell.tsx` with Lucide `Bell`, accessible label/tooltip, badge (`99+` / hide at 0), shown only when admin session exists
- [x] T022 [P] [US1] Create `apps/web/src/components/notifications/NotificationPopover.tsx` with unread/read styles, title, message, timestamp, category, source, thumbnail when `imageUrl` present, empty/loading/error states, keyboard-dismissible panel (no fake sample data)
- [x] T023 [US1] Wire bell beside search in `apps/web/src/components/layout/Header.tsx` without redesigning unrelated toolbar controls
- [x] T024 [US1] Add admin notification API hooks (list + unread-count + mark-read) in `apps/web/src/api/hooks.ts` or `apps/web/src/api/notifications.ts` reusing `apiGet`/`apiPatch` + auth headers
- [x] T025 [US1] On notification activate: mark read, navigate via `href`/entity slug routes (`/movies/:slug`, news/people as applicable), handle missing entity safely

**Checkpoint**: US1 MVP — admin bell + NEW_MOVIE on approve + list/read

---

## Phase 4: User Story 2 — Agent emits only meaningful persisted changes (Priority: P1)

**Goal**: News Agent / catalogue enrichment emit configured categories only after successful meaningful writes; dedupe; no notify on reject/duplicate/failed/unchanged/pending create

**Independent Test**: Trusted news create → one `IMPORTANT_CINEMA_NEWS`; enrich apply → update notify; no-op/duplicate/failed write → zero; pending create → zero `NEW_MOVIE`

### Tests for User Story 2

- [x] T026 [P] [US2] Tests: meaningful movie update creates notification; unchanged reprocess creates none in `packages/intelligence/src/notifications/emit.test.ts`
- [x] T027 [P] [US2] Tests: duplicate article / rejected source / failed write create no notification; concurrent/retry same dedupe key → one row in `packages/intelligence/src/notifications/emit.test.ts`
- [x] T028 [P] [US2] Tests: pending movie create does not emit `NEW_MOVIE`; outbox recoverability after failed emit in `packages/intelligence/src/notifications/emit.test.ts`

### Implementation for User Story 2

- [x] T029 [US2] After successful trusted (accepted) `NewsArticle` create in `packages/intelligence/src/agent/newsRunner.ts`, emit `IMPORTANT_CINEMA_NEWS` with dedupe `IMPORTANT_CINEMA_NEWS:{articleId}`; skip duplicates/rejects
- [x] T030 [US2] After successful meaningful catalogue applies in `packages/intelligence/src/agent/catalogueEnrichment.ts`, emit appropriate update categories; group related changes for the same movie in one run when appropriate; never emit on pending create
- [x] T031 [US2] Map meaningful fields to categories in `packages/intelligence/src/notifications/categories.ts` (details / cast-crew / release date / trailer-poster / theatrical / OTT); suppress insignificant metadata-only changes
- [x] T032 [US2] Call `drainNotificationOutbox` at end of `executeNewsAgentRun` in `packages/intelligence/src/agent/newsScheduler.ts` (piggyback; errors must not fail the run status incorrectly)
- [x] T033 [US2] Accumulate emission stats (`created` / `skipped` / `failed`) on the news agent stats path for later persistence (wire fully in US4 if counters deferred, but collect here)

**Checkpoint**: US2 — emission rules independently verifiable

---

## Phase 5: User Story 3 — Read management and live badge refresh (Priority: P2)

**Goal**: Mark-all-as-read; badge/list refresh ~60s + window focus while admin session active; cleanup on unmount

**Independent Test**: Mark all clears badge; new approve updates badge within ~60s or on focus without full reload; unmount stops duplicate polls

### Tests for User Story 3

- [x] T034 [P] [US3] Tests that mark-all-as-read scopes only to current admin’s `NotificationRead` rows (helper or API contract tests) in `packages/intelligence/src/notifications/emit.test.ts` or API tests

### Implementation for User Story 3

- [x] T035 [US3] Implement `PATCH /api/admin/notifications/read-all` in `apps/api/src/routes/notifications.ts` marking all unread for `req.admin.id` only
- [x] T036 [US3] Add “Mark all as read” action to `apps/web/src/components/notifications/NotificationPopover.tsx`
- [x] T037 [US3] Poll unread-count (and list when popover open) every ~60s while admin session active + refetch on window focus in notification hooks; clean up intervals/listeners on unmount; no 10s polling
- [x] T038 [US3] Document expected refresh delay (≤60s without realtime) in `specs/011-agent-notifications/quickstart.md` if not already clear

**Checkpoint**: US3 — mark-all + polling independently verifiable

---

## Phase 6: User Story 4 — Traceable run notification summaries (Priority: P3)

**Goal**: `NewsAgentRun` / status API show notification counters; emit failures recoverable without crashing API

**Independent Test**: After a mutating news run, status shows `notificationsCreated` / skipped / failed consistent with rows; forced emit failure leaves entity intact

### Tests for User Story 4

- [x] T039 [P] [US4] Tests that notification counters map onto `NewsAgentRun` via `mapStatsToRunCounters` in `packages/intelligence/src/agent/newsScheduler.test.ts` or `emit.test.ts`

### Implementation for User Story 4

- [x] T040 [US4] Extend `NewsAgentStats` / `mapStatsToRunCounters` / finalize update in `packages/intelligence/src/agent/newsRunner.ts` and `packages/intelligence/src/agent/newsScheduler.ts` to persist `notificationsCreated`, `notificationsSkipped`, `notificationsFailed`
- [x] T041 [US4] Extend `getNewsAgentStatus` summary/recent payload in `packages/intelligence/src/agent/newsScheduler.ts` (and passthrough via `apps/api/src/routes/adminNewsAgent.ts`) with notification counters
- [x] T042 [P] [US4] Optionally surface notification counters on `apps/web/src/pages/admin/IntelligenceCenterPage.tsx` (non-blocking; status API first)

**Checkpoint**: US4 — ops visibility

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: FR/SC suite green and quickstart validation

- [x] T043 [P] Run `pnpm test:intelligence` and fix failures covering SC-001–010 / emission cases
- [x] T044 [P] Typecheck/build touched packages after stopping API if Windows Prisma generate lock occurs
- [x] T045 Walk `specs/011-agent-notifications/quickstart.md` scenarios (auth gate, NEW_MOVIE approve, news notify, badge, mark-all, poll, failure isolation)
- [x] T046 [P] Grep for accidental second notification scheduler, public unauthenticated notification feed, or MongoDB notification store and remove if introduced
- [x] T047 [P] Omit DELETE endpoint for v1 unless product already requires it (confirm absent from `apps/api/src/routes/notifications.ts`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately
- **Foundational (Phase 2)**: After Setup — **BLOCKS** all stories
- **US1 (Phase 3)**: After Foundational — MVP bell + list + NEW_MOVIE on approve
- **US2 (Phase 4)**: After Foundational; shares emit helpers; best after US1 API exists for manual E2E
- **US3 (Phase 5)**: After US1 list/unread endpoints exist
- **US4 (Phase 6)**: After US2 emission stats collection
- **Polish (Phase 7)**: After desired stories

### User Story Dependencies

- **US1 (P1)**: After Phase 2 — MVP
- **US2 (P1)**: After Phase 2; coordinates on `emit.ts` / agent files
- **US3 (P2)**: Needs US1 APIs + UI shell
- **US4 (P3)**: Needs US2 stats wiring

### Parallel Opportunities

- T002–T003, T005–T007 foundation [P]
- US1 tests T015–T016 [P]; UI T021–T022 [P]
- US2 tests T026–T028 [P]
- Polish T043–T044, T046–T047 [P]

---

## Parallel Example: User Story 1

```bash
Task: "T015 NEW_MOVIE emit-once tests in packages/intelligence/src/notifications/emit.test.ts"
Task: "T016 auth ownership tests for notification APIs"
Task: "T021 NotificationBell.tsx"
Task: "T022 NotificationPopover.tsx"
# Then T017→T020, T023→T025 sequentially where files overlap
```

## Parallel Example: User Story 2

```bash
Task: "T026 meaningful update / no-op tests"
Task: "T027 duplicate / reject / failed-write / concurrency tests"
Task: "T028 pending-create + outbox recovery tests"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 Setup  
2. Phase 2 Foundational (schema + emit + route mount)  
3. Phase 3 US1 (approve → NEW_MOVIE + admin bell/popover)  
4. **STOP**: validate SC-001 / SC-005 / SC-006  

### Incremental Delivery

1. Foundation → US1 (toolbar) → US2 (agent emission) → US3 (mark-all + poll) → US4 (run counters) → Polish  

### Parallel Team Strategy

After Foundational: Dev A US1 UI+API; Dev B US2 agent emission; Dev C US3 mark-all/poll once list endpoints exist.

---

## Notes

- [P] = different files, no incomplete dependencies
- Audience: **admins only**; `NEW_MOVIE` only on PUBLIC approve; news notify for trusted non-duplicate creates
- Do **not** add a second scheduler, MongoDB store, email/SMS/push, or public visitor feed
- Suggested MVP: **Phases 1–3 (US1)** after Foundational
- Format: all tasks use `- [ ]`, Task ID, optional `[P]`/`[USn]`, and file paths
