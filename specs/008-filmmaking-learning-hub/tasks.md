# Tasks: Filmmaking Learning Hub MVP — UX & curation alignment

**Input**: Design documents from `/specs/008-filmmaking-learning-hub/`  
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Context**: Baseline MVP (schema, public/admin APIs, agent, modal + slug routes, homepage/search, seed) from prior T001–T051 is **already implemented**. This task list covers **post-clarify residual work**: simple public hub UX, Recommended/Latest browsing, `approvedCount`, quality-over-quantity agent/admin guidance, and verification that difficulty/performance tracking stay absent.

**Tests**: Optional — not requested in spec; polish includes manual quickstart validation only.

**Organization**: Grouped by user story for independent delivery.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Monorepo paths from plan.md: `apps/api/src/`, `apps/web/src/`, `packages/database/`, `packages/intelligence/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm baseline and contracts for the UX refresh

- [x] T001 Verify Filmmaking routes/seed/agent baseline still match plan structure under `apps/api/src/routes/filmmaking.ts`, `apps/api/src/routes/adminFilmmaking.ts`, `packages/database/prisma/schema.prisma`, `packages/intelligence/src/agent/filmmakingRunner.ts`, and `apps/web/src/pages/filmmaking/` (no difficulty fields)
- [x] T002 [P] Diff public/admin contracts in `specs/008-filmmaking-learning-hub/contracts/` against live handlers and note gaps for `approvedCount`, sort aliases (`recommended`/`newest`), and score omission on public cards
- [x] T003 [P] Confirm `.env` still documents `YOUTUBE_API_KEY` for filmmaking discovery (no scrape) per `specs/008-filmmaking-learning-hub/quickstart.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: API/type alignment required before public UX stories

**⚠️ CRITICAL**: Complete before US1–US5 UI work that depends on `approvedCount` / sort contracts

- [x] T004 Add computed `approvedCount` (APPROVED videos linked to each active department) to `GET /api/filmmaking/departments` and `GET /api/filmmaking/departments/:slug` in `apps/api/src/routes/filmmaking.ts` per `contracts/public-filmmaking-api.md`
- [x] T005 Extend public list `sort` parsing in `apps/api/src/routes/filmmaking.ts` to accept `recommended` | `newest` (map aliases: `relevance`→recommended, `latest`→newest; keep legacy `quality`→recommended without exposing scores on cards)
- [x] T006 [P] Add `approvedCount?: number` to `FilmmakingDepartmentSummary` / detail types in `apps/web/src/api/filmmakingHooks.ts`
- [x] T007 [P] Ensure public video list/detail mappers in `apps/api/src/routes/filmmaking.ts` never return `qualityScore`, `relevanceScore`, `classificationReason`, `evidence`, or any difficulty field (align with FilmmakingVideoCard contract)
- [x] T008 Grep schema + public/admin filmmaking UI for difficulty/skill-level/Beginner/Intermediate/Advanced and remove any regressions in `packages/database/prisma/schema.prisma`, `apps/web/src/pages/filmmaking/`, `apps/web/src/pages/admin/filmmaking/`, `packages/intelligence/src/agent/filmmakingRunner.ts`

**Checkpoint**: Public departments return counts; sorts match contract; no difficulty leakage — hub/department UI work can proceed

---

## Phase 3: User Story 1 — Simple Filmmaking hub (Priority: P1) 🎯 MVP

**Goal**: `/filmmaking` reads as one inviting composition: hero (“Learn the craft of cinema”), four department cards with craft copy + approved counts, optional Featured strip — no deep taxonomy or full library dump

**Independent Test**: Open `/filmmaking` with seeded departments; see exactly four cards with counts; no topic walls/difficulty; empty Featured when no approved videos

### Implementation for User Story 1

- [x] T009 [US1] Update `DepartmentCard` in `apps/web/src/components/filmmaking/DepartmentCard.tsx` to accept and display `approvedCount` (and optional `icon`) without listing topics
- [x] T010 [US1] Refine `FilmmakingHubPage` in `apps/web/src/pages/filmmaking/FilmmakingHubPage.tsx` so the first viewport is one composition: brand/section + hero headline + one supporting sentence + four department cards (pass `approvedCount` from API); avoid secondary marketing clutter in the hero
- [x] T011 [P] [US1] Add optional Featured Learning strip (~4–8 APPROVED videos) below the department grid on `apps/web/src/pages/filmmaking/FilmmakingHubPage.tsx` using `GET /api/filmmaking/videos` (empty-safe; no fake cards)
- [x] T012 [US1] Ensure hub does not render department topics, difficulty filters, quality scores, or a full tutorial list on `apps/web/src/pages/filmmaking/FilmmakingHubPage.tsx`

**Checkpoint**: Hub matches FR-002 / FR-002a independently

---

## Phase 4: User Story 2 — Curated department library (Priority: P1)

**Goal**: Department pages use search + Recommended/Latest curated browsing; topic filters de-emphasized; cards stay free of difficulty/scores; modal + shareable slug unchanged

**Independent Test**: Open `/filmmaking/cinematography`; switch Recommended/Latest; search works; topic UI (if any) is secondary; cards have no difficulty; modal + `/filmmaking/video/:slug` still work

### Implementation for User Story 2

- [x] T013 [US2] Add Recommended / Latest sort controls on `apps/web/src/pages/filmmaking/FilmmakingDepartmentPage.tsx` wired to `sort=recommended` | `sort=newest` via `useFilmmakingDepartmentVideos` in `apps/web/src/api/filmmakingHooks.ts`
- [x] T014 [US2] De-emphasize full topic chip wall on `apps/web/src/pages/filmmaking/FilmmakingDepartmentPage.tsx` (e.g. collapse behind “Filter by topic”, limit visible chips, or move below primary sort/search) so internal taxonomy is not the primary UI
- [x] T015 [P] [US2] Confirm `VideoLibraryCard` in `apps/web/src/components/filmmaking/VideoLibraryCard.tsx` shows only thumbnail, title, channel, department, language — no difficulty or quality score
- [x] T016 [P] [US2] Confirm `FilmmakingVideoModal` in `apps/web/src/components/filmmaking/FilmmakingVideoModal.tsx` and `FilmmakingVideoPage` in `apps/web/src/pages/filmmaking/FilmmakingVideoPage.tsx` omit difficulty and admin-only scores while keeping topics/metadata + Watch original
- [x] T017 [US2] Default department video query sort to `recommended` in `apps/web/src/pages/filmmaking/FilmmakingDepartmentPage.tsx` / hooks when no `sort` param is set

**Checkpoint**: US2 curated browse works without difficulty or topic-wall dominance

---

## Phase 5: User Story 3 — Admin discovery quality (Priority: P1)

**Goal**: Agent/admin reinforce quality-over-quantity and no difficulty; soft catalogue targets visible on dashboard; StudioBinder-class sources remain reference/registry only

**Independent Test**: Admin dashboard shows per-department approved counts; agent run still 409 when busy; classification never writes difficulty; discovery prefers trusted sources

### Implementation for User Story 3

- [x] T018 [US3] Surface soft quality-target hints on `apps/web/src/pages/admin/filmmaking/FilmmakingDashboardPage.tsx` using `byDepartment.approved` (~20–40 Script/Direction/Cinematography; ~15–30 Music) — informational only, not blocking
- [x] T019 [US3] Cap or pace discovery volume in `packages/intelligence/src/agent/filmmakingRunner.ts` (lower default `limit` / per-query `maxResults` toward quality-first) and document trusted-first behavior; still never auto-approve; never assign difficulty
- [x] T020 [P] [US3] Add brief admin copy on `apps/web/src/pages/admin/filmmaking/FilmmakingAgentPage.tsx` that discovery prefers quality over catalogue size and does not use learner difficulty levels
- [x] T021 [P] [US3] Verify seed trusted sources in `packages/database/prisma/seed-filmmaking.ts` treat educator brands as registry entries only (no scraped article/curriculum text bodies)

**Checkpoint**: Admin/agent align with FR-022a/b and FR-035

---

## Phase 6: User Story 4 — Homepage & search (Priority: P2)

**Goal**: Learn Filmmaking + search remain APPROVED-only and free of difficulty; links use shareable video slugs

**Independent Test**: Homepage section empty-safe; with approvals, sample cards link to `/filmmaking/video/:slug`; search Filmmaking hits have no difficulty labels

### Implementation for User Story 4

- [x] T022 [P] [US4] Review Learn Filmmaking block on `apps/web/src/pages/HomePage.tsx` for empty-safe CTA + small approved sample (no fake cards; no difficulty)
- [x] T023 [P] [US4] Confirm Filmmaking search category mapping in `apps/api/src/routes/search.ts` (or equivalent) and web search UI omits difficulty and only returns APPROVED items linking to `/filmmaking/video/:slug`

**Checkpoint**: US4 still passes SC-010 with clarified UX

---

## Phase 7: User Story 5 — Config surfaces (Priority: P2)

**Goal**: Admin departments/topics/sources remain configurable; public stays simple while admin retains full topic taxonomy

**Independent Test**: Admin topics page lists seeded topics; public hub still does not dump those topics; four active departments only

### Implementation for User Story 5

- [x] T024 [P] [US5] Confirm admin Topics/Departments/Sources pages under `apps/web/src/pages/admin/filmmaking/` still CRUD config without adding difficulty fields
- [x] T025 [US5] Optionally show `approvedCount` (or `_count` videos) on `apps/web/src/pages/admin/filmmaking/FilmmakingDepartmentsPage.tsx` for operators comparing soft quality targets

**Checkpoint**: Config extensibility preserved; public/internal taxonomy split intact

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Validation across stories

- [x] T026 [P] Re-run difficulty/score leak grep across `apps/web/src/pages/filmmaking/`, `apps/web/src/components/filmmaking/`, `apps/api/src/routes/filmmaking.ts`
- [x] T027 [P] Smoke mobile hub + department sort + modal ESC path on `apps/web` Filmmaking routes
- [x] T028 Execute validation scenarios in `specs/008-filmmaking-learning-hub/quickstart.md` (hub simplicity, Recommended/Latest, no difficulty, agent 409, APPROVED-only)
- [x] T029 Mark completed items and note residual gaps (if any) in `specs/008-filmmaking-learning-hub/tasks.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Start immediately (baseline verify)
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS** US1 card counts and US2 sort wiring
- **US1 (Phase 3)**: After T004–T006 (needs `approvedCount`)
- **US2 (Phase 4)**: After T005 (needs sort aliases); can parallel with US1 UI after foundation
- **US3 (Phase 5)**: Independent of US1/US2 UI after T008; can parallel
- **US4 (Phase 6)**: Independent polish; parallel after foundation
- **US5 (Phase 7)**: Independent; parallel after foundation
- **Polish (Phase 8)**: After desired story work

### User Story Dependencies

- **US1 (P1)**: Foundation (`approvedCount` types/API)
- **US2 (P1)**: Foundation (sort contract); modal/slug already exist
- **US3 (P1)**: No UI dependency on US1/US2
- **US4 (P2)**: Independent verification
- **US5 (P2)**: Independent; optional count display can wait for T004

### Parallel Opportunities

- T002 ∥ T003 after T001
- T006 ∥ T007 ∥ T008 after T004/T005 started
- T011 ∥ T012 with T009/T010 (careful same-file hub edits — prefer sequential on `FilmmakingHubPage.tsx`)
- T015 ∥ T016 during US2
- T020 ∥ T021 during US3
- T022 ∥ T023 (US4)
- T024 ∥ T025 (US5)
- T026 ∥ T027 during polish

---

## Parallel Example: User Story 1

```bash
# After foundation (T004–T006):
Task: "Update DepartmentCard approvedCount in apps/web/src/components/filmmaking/DepartmentCard.tsx"
Task: "Refine FilmmakingHubPage composition in apps/web/src/pages/filmmaking/FilmmakingHubPage.tsx"
# Then Featured strip (depends on hub page structure):
Task: "Add Featured Learning strip on FilmmakingHubPage.tsx"
```

## Parallel Example: User Story 2

```bash
Task: "Confirm VideoLibraryCard has no difficulty/scores in apps/web/src/components/filmmaking/VideoLibraryCard.tsx"
Task: "Confirm modal/slug pages omit admin scores in FilmmakingVideoModal.tsx and FilmmakingVideoPage.tsx"
# Sequential on department page:
Task: "Add Recommended/Latest sort on FilmmakingDepartmentPage.tsx"
Task: "De-emphasize topic chip wall on FilmmakingDepartmentPage.tsx"
```

---

## Implementation Strategy

### MVP First (US1 + foundation)

1. Complete Phase 1–2 (`approvedCount` + sort + no-difficulty guard)
2. Complete Phase 3 (simple hub)
3. **STOP and VALIDATE** hub independently
4. Then US2 curated department browse

### Incremental Delivery

1. Foundation → US1 hub → demo  
2. US2 department UX → demo  
3. US3 agent/dashboard quality hints → demo  
4. US4/US5 verify → Polish/quickstart  

### Parallel Team Strategy

- Dev A: Foundation + US1  
- Dev B: US2 (after T005)  
- Dev C: US3 + US5  

---

## Notes

- Prior baseline tasks (old T001–T051) are superseded by this refresh list; do not re-implement schema/agent from scratch unless T001 finds regressions
- No difficulty / learner performance tracking anywhere (FR-035)
- Quality caps are soft operational targets, not DB constraints
- [P] = different files, no incomplete dependencies
- Commit after each task or logical group when asked
- **Implement 2026-10-06**: All T001–T029 completed. Residual: none blocking — optional live browser smoke of modal ESC on a device if desired; agent volume caps are soft (limit/maxResults defaults).
- **Compliance remediation 2026-10-11** (no new Spec Kit feature): Browser scrape discovery disabled in production/default; admin URL submit + editorial fields; privacy-enhanced embeds; governance copy. See `docs/filmmaking-youtube-compliance-audit.md` and `docs/filmmaking-youtube-api-use-case.md`. Multi-channel `search.list` remains off pending approval (FR-044a historical API path not silently re-enabled).
