# Implementation Plan: Intelligence Center Ops

**Branch**: `012-intelligence-center-ops` | **Date**: 2026-10-11 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/012-intelligence-center-ops/spec.md`

## Summary

Restructure `/admin/intelligence` into Daily ops / Catalogue / Adjacent lanes; surface news-agent status and pending-movie counts; demote YouTube URL Scraper to Advanced; wire Social person discovery in UI; force daily (and any remaining) agent movie creates to `PENDING_REVIEW`; quarantine frontend AI job stubs; document scheduler priorities. No new agent products.

## Technical Context

**Language/Version**: TypeScript (Node 20+, Vite React app)  
**Primary Dependencies**: Express API, Prisma, `@chitrapata/intelligence`, React Query, React Router  
**Storage**: PostgreSQL via Prisma (`Movie.publicationStatus`, `NewsAgentRun`, AIUpdate)  
**Testing**: Node test runner in `packages/intelligence`; light UI smoke via manual quickstart  
**Target Platform**: Web admin (desktop-first, usable on tablet)  
**Project Type**: Monorepo web application (apps/web + apps/api + packages/intelligence)  
**Performance Goals**: Intelligence Center loads with parallel status queries under normal admin use  
**Constraints**: Preserve existing agent APIs; do not auto-approve movies/videos; scrapers stay optional  
**Scale/Scope**: One admin page restructure + daily create gate + social discover CTA + stub quarantine

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Status |
|------|--------|
| Kannada-first product identity | Pass — ops UI English OK; public surfaces unchanged |
| Data-separated UI | Pass — Center continues to call APIs |
| Differentiator features first | Pass — news/catalogue/theatre prioritized over adjacent |
| Mobile-first / PWA | Pass — admin layout already responsive enough |
| Accessible cinematic craft | Pass — reuse existing admin patterns; no purple/template redesign |

**Post-design**: Pass — no constitution amendments required.

## Project Structure

### Documentation (this feature)

```text
specs/012-intelligence-center-ops/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── intelligence-center-ops-api.md
└── tasks.md
```

### Source Code (repository root)

```text
apps/web/src/pages/admin/
├── IntelligenceCenterPage.tsx    # Three-lane restructure
└── SocialIntelligencePage.tsx    # Discover CTA
apps/web/src/ai/
├── jobs/registry.ts              # Quarantine stubs
└── ARCHITECTURE.md               # Point to real agents
packages/intelligence/src/agent/
└── dailyRunner.ts                # PENDING_REVIEW on create
apps/api/src/routes/
└── (unchanged endpoints; reuse news-agent status, admin movies, social discovery)
```

## Complexity Tracking

| Violation | Why needed | Simpler alternative rejected because |
|-----------|------------|--------------------------------------|
| Keep scraper API while demoting UI | Ops may still need year scrape | Deleting scraper breaks 006/007 investment without product ask |

## Phase 0 / Phase 1

See `research.md`, `data-model.md`, `contracts/`, `quickstart.md`.
