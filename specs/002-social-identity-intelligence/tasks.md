# Tasks: Official Social Account Discovery & Verification

**Input**: Design documents from `/specs/002-social-identity-intelligence/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Included (spec FR-020 / SC-002)

**Organization**: By user story; foundation blocks all stories.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Create `packages/intelligence/src/social/` package layout (types, providers, scoring, discovery, verification, health, config)
- [x] T002 [P] Add `docs/social-identity-intelligence.md` architecture stub linking to spec/plan
- [x] T003 [P] Export social module from `packages/intelligence/src/index.ts`

---

## Phase 2: Foundational (Blocking)

- [x] T004 Add Prisma enums + models (`PersonSocialAccount`, evidence, histories, `ProfileClaim`) and Person relation in `packages/database/prisma/schema.prisma`
- [x] T005 Add `AgentRunType` social job enums + optional `SourceType` SEARCH_ENGINE/COMMUNITY
- [x] T006 Create migration `packages/database/prisma/migrations/*_social_identity/`
- [x] T007 Implement `social/config.ts` defaults + IntelligenceConfig load/save
- [x] T008 Implement `social/normalize.ts` URL/handle normalization + dedupe keys
- [x] T009 Implement `social/scoring.ts` with primary-evidence gate + unit tests
- [x] T010 Implement `SocialProvider` interface + registry with Website/Instagram/Facebook/YouTube/X/Threads providers (compliant discovery stubs)
- [x] T011 Implement candidate upsert service (create UNVERIFIED accounts + SEARCH/STRUCTURED evidence)

**Checkpoint**: Schema + scoring + providers ready

---

## Phase 3: User Story 1 — Public official social links (P1) 🎯 MVP

**Goal**: Person page + public API show verified-official accounts with badge only

- [x] T012 [US1] Public `GET /api/people/:idOrSlug/social-accounts` in `apps/api/src/routes/people.ts`
- [x] T013 [US1] Sync VERIFIED_OFFICIAL → Person flat URL columns helper
- [x] T014 [US1] `OfficialSocial` component + wire `PersonDetailPage.tsx`
- [x] T015 [US1] `usePersonSocialAccounts` hook in `apps/web/src/api/hooks.ts`

---

## Phase 4: User Story 2 — Evidence-based admin verification (P1)

**Goal**: Editors review evidence, approve/reject/request-review; history append-only

- [x] T016 [US2] Admin router `apps/api/src/routes/adminSocial.ts` (list/detail/verify/reject/request-review/evidence)
- [x] T017 [US2] Mount under `/api/admin/social` in `apps/api/src/main.ts`
- [x] T018 [US2] `verification.ts` applyStatusChange + history rows
- [x] T019 [US2] Admin `SocialIntelligencePage.tsx` candidate detail + evidence viewer + actions
- [x] T020 [US2] Route `/admin/social` + nav link

---

## Phase 5: User Story 3 — Discovery without asserting ownership (P1)

**Goal**: Discovery creates UNVERIFIED candidates; TMDB/IMDb/Wiki = structured discovery only

- [x] T021 [US3] `discovery.ts` alias generation + provider orchestration
- [x] T022 [US3] Port Wikidata/CSE rules from `research-person-social.ts` into providers (STRUCTURED_DATABASE_REFERENCE / SEARCH_DISCOVERY)
- [x] T023 [US3] `POST /admin/social/discovery/person/:personId` + reverify endpoints
- [x] T024 [US3] Unit tests: search-only → not VERIFIED_OFFICIAL; official website path → VERIFIED_OFFICIAL when thresholds met

---

## Phase 6: User Story 4 — Dashboard (P2)

- [x] T025 [US4] `GET /admin/social/dashboard` counts
- [x] T026 [US4] Dashboard UI sections (counts + queues)
- [x] T027 [US4] Config GET/PUT for scoring weights

---

## Phase 7: User Story 5 — Health + handle history (P2)

- [ ] T028 [US5] `health.ts` existence/handle-change checks + intervals
- [ ] T029 [US5] Handle history writes; INACTIVE/NEEDS_REVIEW on failure
- [x] T030 [US5] `socialRunner.ts` AgentRun jobs + scheduler hook
- [x] T031 [US5] Tests: handle change; disappearance; conflict → NEEDS_REVIEW

---

## Phase 8: User Story 6 — Claim profile foundation (P3)

- [x] T032 [US6] ProfileClaim CRUD admin endpoints (pending, no auto-verify)
- [x] T033 [US6] Person page “Claim this profile” stub linking to future flow (optional CTA)

---

## Phase 9: Polish

- [x] T034 Complete `docs/social-identity-intelligence.md` (architecture, scoring, API, jobs, privacy)
- [x] T035 Weak-evidence accumulation test (no primary → not VERIFIED_OFFICIAL)
- [x] T036 Fan-page-only test → UNVERIFIED
- [x] T037 Gallery separation note in docs (no image rights from social verify)

## Dependencies

- Phase 2 blocks all stories
- US1/US2/US3 can proceed after T011 (US1 needs at least seed/manual accounts; US3 produces them)
- US4 depends on US2 list APIs
- US5 depends on accounts existing
- US6 can parallel after T004

## Implementation Strategy

MVP = Phase 2 + US1 + US2 + US3 (discover → evidence → verify → public display). Then dashboard, health, claims, docs/tests polish.
