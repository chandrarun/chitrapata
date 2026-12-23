# Tasks: Kannada Cinema PWA (ಚಿತ್ರಪಟ)

**Input**: Design documents from `/specs/001-kannada-cinema-pwa/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Optional — not explicitly required; polish includes build/typecheck/quickstart validation

**Organization**: Tasks grouped by user story for incremental delivery

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1–US5 mapping
- Include exact file paths

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize Vite React TypeScript app and tooling

- [ ] T001 Create Vite React-TS project at repo root and folder structure per `plan.md` (`src/types`, `src/data`, `src/services`, `src/components/*`, `src/pages`, `src/hooks`, `src/lib`, `public/icons`)
- [ ] T002 Install dependencies: `react-router-dom`, `lucide-react`, `vite-plugin-pwa`, `react-helmet-async`, Tailwind CSS, `clsx`, `tailwind-merge`
- [ ] T003 [P] Configure Tailwind + cinematic design tokens and fonts in `src/index.css` / Tailwind config
- [ ] T004 [P] Configure `vite.config.ts` with PWA plugin stub, path aliases if needed, and `tsconfig` strictness

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Types, mock data, services, layout shell, routing, SEO, common UI

**⚠️ CRITICAL**: Blocks all user stories

- [ ] T005 Create domain types in `src/types/index.ts` per `data-model.md`
- [ ] T006 [P] Create mock fixtures in `src/data/` (movies, people, news, buzz, gallery, testimonials, events, videos)
- [ ] T007 Implement mock services in `src/services/` matching `contracts/mock-api.md`
- [ ] T008 [P] Create common UI: `src/components/common/{Button,Badge,Skeleton,EmptyState,Seo}.tsx` and `src/lib/{cn,format,labels}.ts`
- [ ] T009 Create layout: `src/components/layout/{Header,MobileNavigation,Footer,AppShell}.tsx`
- [ ] T010 Wire `src/App.tsx` + `src/main.tsx` with Router, HelmetProvider, lazy routes, NotFound
- [ ] T011 Add PWA assets: `public/icons/*`, `public/offline.html`, finalize manifest in `vite.config.ts`

**Checkpoint**: App boots with chrome; services return mock data

---

## Phase 3: User Story 1 — Discover Cinema on Home (Priority: P1) 🎯 MVP

**Goal**: Cinematic homepage with ordered sections and working CTAs

**Independent Test**: Load `/` — all 13 sections present with content

- [ ] T012 [P] [US1] Build `src/components/hero/HeroStory.tsx`
- [ ] T013 [P] [US1] Build movie section components: `MovieCard`, `MovieCarousel`, `MovieGrid`, `MovieStatus` in `src/components/movies/`
- [ ] T014 [P] [US1] Build `NewsCard`/`NewsList`, buzz teaser, `FeaturedTestimonial`, gallery teaser, people strip, calendar teaser, newsletter block
- [ ] T015 [US1] Build `src/components/movies/MovieTimeline.tsx` for production status section
- [ ] T016 [US1] Assemble `src/pages/HomePage.tsx` in constitution order and route `/`

**Checkpoint**: Home is demoable

---

## Phase 4: User Story 2 — Browse Movies & Production Status (Priority: P1)

**Goal**: Now-showing, upcoming, movies index, movie detail with full profile

**Independent Test**: `/movies/now-showing`, `/movies/upcoming`, `/movies/:slug` complete

- [ ] T017 [P] [US2] Create `src/pages/MoviesPage.tsx`, `NowShowingPage.tsx`, `UpcomingPage.tsx`
- [ ] T018 [US2] Create `src/pages/MovieDetailPage.tsx` (header, cast, crew, journey, gallery, videos, news, testimonials)
- [ ] T019 [US2] Add Kannada status label helpers and SEO for movie routes

**Checkpoint**: Movie discovery + detail complete

---

## Phase 5: User Story 3 — News & Industry Buzz (Priority: P1)

**Goal**: News listing with filters/search; article detail; buzz page

**Independent Test**: `/news` filter/search; `/news/:slug`; `/buzz`

- [ ] T020 [P] [US3] Create `src/pages/NewsPage.tsx` with category filters + search
- [ ] T021 [P] [US3] Create `src/pages/NewsDetailPage.tsx`
- [ ] T022 [US3] Create `src/pages/BuzzPage.tsx` with editorial labels

**Checkpoint**: Editorial surfaces complete

---

## Phase 6: User Story 4 — Gallery & People (Priority: P2)

**Goal**: Premium gallery + filmmaker directory + person profiles

**Independent Test**: Gallery filters/lightbox; filmmaker categories; person profiles

- [ ] T023 [P] [US4] Build `src/components/gallery/{GalleryFilters,GalleryMasonry,GalleryLightbox,GalleryCard}.tsx` + favorites hook
- [ ] T024 [US4] Create gallery pages: `GalleryPage.tsx`, `GalleryMoviePage.tsx`, `GalleryActorPage.tsx`
- [ ] T025 [P] [US4] Build `PersonCard`/`PersonProfile` in `src/components/filmmakers/`
- [ ] T026 [US4] Create `FilmmakersPage.tsx`, category routes, `PersonDetailPage.tsx`

**Checkpoint**: Photography archive + people profiles complete

---

## Phase 7: User Story 5 — Calendar, Search, Testimonials & PWA (Priority: P2)

**Goal**: Calendar, search overlay, testimonials page, install/offline polish

**Independent Test**: `/calendar`, search, `/testimonials`, PWA install + offline

- [ ] T027 [P] [US5] Create `src/pages/CalendarPage.tsx` with month filter
- [ ] T028 [P] [US5] Create `src/components/search/SearchOverlay.tsx` + `/search` page
- [ ] T029 [P] [US5] Create `src/pages/TestimonialsPage.tsx` + refine editorial testimonial components
- [ ] T030 [US5] Create static pages `About`, `Contact`, `Advertise`, `Privacy`, `Terms`, `Editorial` + wire footer
- [ ] T031 [US5] Implement install prompt UI and verify service worker/offline fallback

**Checkpoint**: Full MVP navigable + installable

---

## Phase 8: Polish & Cross-Cutting

- [ ] T032 [P] README with brand, scripts, quickstart pointer
- [ ] T033 Fix TypeScript/React warnings; ensure no dead links
- [ ] T034 Run `npm run build` + preview; validate quickstart.md checklist
- [ ] T035 Mark completed tasks in `tasks.md` and note any follow-ups

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 → US4 → US5 → Polish
- After Phase 2, US2–US5 could parallelize; sequential preferred for single agent
- US1 home teasers may reuse components from later stories — create minimal stubs first, enrich in later phases

## Parallel Example: Phase 2

```text
T006 mock fixtures || T008 common UI || T005 types (types first if conflict)
T009 layout after T008
T010 after T007+T009
```

## Implementation Strategy

1. Setup + Foundation
2. Ship Home (US1) as visual MVP
3. Movies (US2) + News/Buzz (US3)
4. Gallery/People (US4) + Calendar/Search/PWA (US5)
5. Polish and converge
