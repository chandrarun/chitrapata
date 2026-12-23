# Implementation Plan: Official Social Account Discovery & Verification

**Branch**: `002-social-identity-intelligence` | **Date**: 2026-09-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-social-identity-intelligence/spec.md`

## Summary

Build an evidence-first **Social Identity Intelligence** subsystem: discover candidate social accounts for Kannada cinema people, attach independent evidence, score with configurable weights, and only promote to `VERIFIED_OFFICIAL` when primary/official evidence exists. Reuse Person, Source, EntityAlias, IntelligenceConfig, and in-process AgentRun scheduling. Persist multi-platform accounts in new Prisma models (keeping flat Person URL columns synced for compatibility). Expose public social links on person pages and an Admin Social Intelligence review UI.

## Technical Context

**Language/Version**: TypeScript 5.x (Node 20+), React 19

**Primary Dependencies**: Express (`apps/api`), Prisma, `@chitrapata/intelligence`, Vite React (`apps/web`), Vitest

**Storage**: PostgreSQL via Prisma (`packages/database`)

**Testing**: Vitest unit tests in `packages/intelligence` (+ API route smoke where practical)

**Target Platform**: Web (Chitrapata API + PWA admin/public)

**Project Type**: Monorepo web application (api + web + shared packages)

**Performance Goals**: Discovery/reverify for a single person completes within typical admin wait (async job + poll); public person social GET p95 under normal API latency; health checks batch rate-limited

**Constraints**: No CAPTCHA/auth bypass; no private account scraping; no inventing URLs; discovered ≠ official; gallery rights separate; constitution data-separated UI

**Scale/Scope**: All Person records over time; 6 platforms initially; admin dashboard + person public section; claim-profile schema foundation only

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Gate | Status | Notes |
|------|--------|-------|
| Kannada-first labels on public UI | PASS | Official Social section uses Kannada-capable labels where product already does |
| Data-separated UI | PASS | Social accounts via API hooks/services, not hard-coded |
| Differentiator features | PASS | Strengthens people profiles without displacing differentiators |
| Mobile-first / PWA | PASS | Person social + admin pages follow existing responsive patterns |
| Accessible cinematic craft | PASS | Reuse existing person/admin visual language; no card clutter in hero |
| Stack | PASS | React/Vite/Express/Prisma — constitution NestJS deferral overridden by explicit user request for Prisma/API |
| Spec Kit flow | PASS | specify → plan → tasks → implement |

**Post-design re-check**: PASS — models/APIs stay behind services; flat Person URLs remain compatibility mirrors only.

## Project Structure

### Documentation (this feature)

```text
specs/002-social-identity-intelligence/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── social-identity-api.md
└── tasks.md

docs/social-identity-intelligence.md
```

### Source Code (repository root)

```text
packages/database/prisma/
├── schema.prisma                    # enums + PersonSocialAccount + related models
└── migrations/…_social_identity/

packages/intelligence/src/
├── social/
│   ├── types.ts                     # SocialProvider interface, candidates, details
│   ├── providers/
│   │   ├── registry.ts
│   │   ├── website.ts
│   │   ├── instagram.ts             # Wikidata/CSE/public metadata only
│   │   ├── facebook.ts
│   │   ├── youtube.ts
│   │   ├── x.ts
│   │   └── threads.ts
│   ├── discovery.ts
│   ├── evidence.ts
│   ├── scoring.ts
│   ├── verification.ts
│   ├── health.ts
│   ├── normalize.ts
│   └── config.ts                    # default weights/thresholds ↔ IntelligenceConfig
├── agent/socialRunner.ts            # named jobs via AgentRun
└── index.ts                         # exports

apps/api/src/routes/
├── people.ts                        # GET /:idOrSlug/social-accounts (public)
├── adminSocial.ts                   # admin social APIs
└── ...

apps/web/src/
├── pages/PersonDetailPage.tsx       # Official Social section
├── pages/admin/SocialIntelligencePage.tsx
├── components/people/OfficialSocial.tsx
└── api/hooks.ts                     # usePersonSocialAccounts, admin hooks
```

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| New social models vs only Evidence+Person columns | Multi-platform, evidence graph, history, health | Flat URLs cannot represent candidates, rejection, dual Instagram, or handle history |
| In-process jobs instead of BullMQ | BullMQ/Redis not in repo | Spec allows AgentRun pattern; queue names documented for later BullMQ |
| Provider stubs without full platform APIs | Official APIs often require app review/keys | Graceful no-op + Wikidata/CSE/website keeps compliance; keys enable richer discovery later |
