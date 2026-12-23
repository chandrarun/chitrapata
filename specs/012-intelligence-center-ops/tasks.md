# Tasks: Intelligence Center Ops

**Input**: Design documents from `/specs/012-intelligence-center-ops/`  
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel
- **[Story]**: Which user story (US1–US5)

## Phase 1: Setup

- [x] T001 Confirm feature dir `specs/012-intelligence-center-ops` and `.specify/feature.json` point at it

## Phase 2: Foundational

- [x] T002 Set `publicationStatus: 'PENDING_REVIEW'` on movie create in `packages/intelligence/src/agent/dailyRunner.ts` per FR-007, US4
- [x] T003 [P] Add/adjust unit coverage that daily (or shared create helper) pending gate is asserted in `packages/intelligence` tests per SC-002, US4

## Phase 3: User Story 1 — Daily ops lane (P1)

**Goal**: First lane = News + Daily + pending counts + Needs Review  
**Independent Test**: `/admin/intelligence` Daily ops first viewport

- [x] T004 Restructure `apps/web/src/pages/admin/IntelligenceCenterPage.tsx` Daily ops lane: News Agent, Daily run, fetch `GET /admin/news-agent/status`, pending-movie count via admin movies query, Needs Review (+ approve-all) per FR-001, FR-002, US1
- [x] T005 [P] Deep-link pending count to `/admin?status=PENDING_REVIEW` (or equivalent Admin Pending filter) per US1/AC3

## Phase 4: User Story 2 — Catalogue lane (P1)

**Goal**: Monthly + Full Movie primary; scraper Advanced  
**Independent Test**: Scraper collapsed; Full Movie one click

- [x] T006 Move Monthly + Full Movie Agent + sources/run history into Catalogue lane in `IntelligenceCenterPage.tsx` per FR-003, US2
- [x] T007 Collapse YouTube URL Scraper under Advanced (details closed by default) with primary-path copy per FR-004, US2

## Phase 5: User Story 3 — Adjacent + Social discover (P2)

**Goal**: Satellite links; Social Discover CTA  
**Independent Test**: Discover from Social UI

- [x] T008 Add Adjacent lane (Filmmaking + Social links; slim/remove competing header noise) in `IntelligenceCenterPage.tsx` per FR-005, US3
- [x] T009 Wire Discover accounts on `apps/web/src/pages/admin/SocialIntelligencePage.tsx` to `POST /admin/social/discovery/person/:personId` per FR-006, US3

## Phase 6: User Story 5 — Quarantine stubs (P3)

- [x] T010 [P] Set all stub jobs `enabled: false` in `apps/web/src/ai/jobs/registry.ts` and document real agents in `apps/web/src/ai/ARCHITECTURE.md` per FR-008, US5

## Phase 7: Polish

- [x] T011 [P] Document scheduler priority in Center helper copy and ensure `quickstart.md` matches FR-010
- [x] T012 Walk `quickstart.md` smoke checks

## Dependencies

- Foundational T002 before claiming US4 done
- US1 (T004–T005) and US2 (T006–T007) share same page file — sequence carefully
- US3 Social (T009) independent of Center after T008
- US5 (T010) independent

## Parallel example

```text
T003 || T010
T005 after T004
T009 || T011
```

## Implementation strategy

1. Gate daily creates (T002–T003)  
2. Restructure Center lanes (T004–T008)  
3. Social discover + stub quarantine (T009–T010)  
4. Smoke (T012)
