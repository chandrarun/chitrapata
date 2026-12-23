# Implementation Plan: Kannada Cinema PWA (ಚಿತ್ರಪಟ)

**Branch**: `001-kannada-cinema-pwa` | **Date**: 2026-09-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-kannada-cinema-pwa/spec.md`

## Summary

Build a production-quality frontend MVP for **ಚಿತ್ರಪಟ** — a Kannada-first, mobile-first Progressive Web App combining cinema news, movie discovery, production lifecycle tracking, filmmaker stories, and a photography archive. Use React + TypeScript + Vite + Tailwind + React Router + Lucide + `vite-plugin-pwa`, with typed models and mock services so a future CMS/API can replace local JSON without rewriting UI.

## Technical Context

**Language/Version**: TypeScript 5.x, React 19, Node 22+ for tooling

**Primary Dependencies**: Vite 6, Tailwind CSS 4 (or 3 if 4 tooling friction), React Router 7, Lucide React, `vite-plugin-pwa`, `react-helmet-async` (SEO), optional `clsx`/`tailwind-merge`

**Storage**: Local mock JSON modules + `localStorage` for favorites/bookmarks; no server DB in MVP

**Testing**: Vitest + React Testing Library for smoke/unit; manual route/PWA checklist; Lighthouse on production build

**Target Platform**: Modern mobile & desktop browsers; installable PWA (Chromium/Android primary; Safari best-effort)

**Project Type**: Single-page web application (frontend-only MVP)

**Performance Goals**: Lighthouse Performance/A11y/BP/SEO ≥90; route-level code splitting; lazy images; perceived instant navigation on mock data

**Constraints**: Kannada-first UI; dark cinematic design (charcoal/gold); no hard-coded content in components; no copyrighted scraped images; offline shell + fallback; CMS-ready service layer

**Scale/Scope**: ~15–20 routes, ~8–12 movies, ~12–20 people, ~15–25 news/buzz items, ~40–60 gallery images in mock data; full component library as specified

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Kannada-First Product Identity | PASS | Nav, section titles, statuses, CTAs in Kannada; brand lockup defined |
| II. Data-Separated UI (CMS-Ready) | PASS | Models + services + mock JSON; UI consumes async service APIs |
| III. Differentiator Features First | PASS | Production timeline, testimonials, gallery, people profiles, calendar prioritized in tasks |
| IV. Mobile-First Performance & PWA | PASS | Bottom nav, PWA plugin, lazy routes/images in plan |
| V. Accessible Cinematic Craft | PASS | Design tokens, semantic HTML, focus states, sparse cards |

**Post-design re-check**: PASS — structure and contracts preserve service swap path; no unjustified complexity.

## Project Structure

### Documentation (this feature)

```text
specs/001-kannada-cinema-pwa/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── mock-api.md
└── tasks.md
```

### Source Code (repository root)

```text
public/
├── icons/                 # PWA icons
├── offline.html           # Offline fallback
└── favicon.svg

src/
├── main.tsx
├── App.tsx
├── index.css              # Design tokens + Tailwind
├── vite-env.d.ts
├── types/                 # Domain models
├── data/                  # Mock JSON / fixtures
├── services/              # Mock API functions (swap-ready)
├── hooks/                 # useFavorites, useMediaQuery, etc.
├── lib/                   # cn(), formatDate, seo helpers
├── components/
│   ├── layout/
│   ├── hero/
│   ├── movies/
│   ├── news/
│   ├── filmmakers/
│   ├── testimonials/
│   ├── gallery/
│   ├── calendar/
│   ├── search/
│   └── common/
├── pages/                 # Route-level pages (lazy)
└── assets/                # Local placeholders if needed

index.html
vite.config.ts
tailwind.config.ts / @tailwindcss
tsconfig.json
package.json
```

**Structure Decision**: Single Vite React app at repo root (not monorepo). Frontend-only MVP; future NestJS backend would live alongside or in a separate package later without forcing a rewrite of `services/`.

## Complexity Tracking

> No constitution violations requiring justification.
