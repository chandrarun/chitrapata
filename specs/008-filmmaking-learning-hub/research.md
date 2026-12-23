# Research: Filmmaking Learning Hub MVP

**Feature**: `008-filmmaking-learning-hub`  
**Date**: 2026-10-06  
**Updated**: Clarifications — no difficulty (no performance tracking); simple public UX; quality caps; StudioBinder reference-only; public vs internal taxonomy.

## 1. Separate library vs extend catalogue `Video`

**Decision**: New Prisma models (`FilmmakingVideo`, departments, topics, sources, evidence, agent runs). Keep catalogue `Video` for trailers/full movies only.

**Rationale**: Spec requires multi-department/topic taxonomy, educational evidence, trusted sources, and a distinct admin queue. Catalogue `Video` is movie/person-scoped with `VideoType` / full-movie review — overloading it would couple unrelated products.

**Alternatives considered**:
- Extend `Video` with nullable filmmaking fields — rejected (schema/UX pollution, wrong uniqueness keys).
- Reuse Intelligence `Source` / `AgentRun` tables — rejected (different semantics; keep Filmmaking-prefixed tables for clarity).

## 2. YouTube discovery mechanism

**Decision**: Official **YouTube Data API v3** (`search.list` + `videos.list` for metadata) only. Reuse patterns from `packages/database/src/youtube/trailers.ts` and `fullMovies.ts` (quota stop, pacing, optional CSE only if needed for channel discovery — prefer Data API channel/search first).

**Rationale**: Spec clarification; matches “permitted API”; avoids Playwright dependency used by full-movie URL scraper.

**Alternatives considered**:
- Browser scrape — rejected by clarification.
- Hybrid API + scrape — rejected for MVP complexity/quota clarity.

## 3. Difficulty / skill levels

**Decision**: **Omit entirely** from schema, APIs, UI, and classification output. Reaffirmed after simplified UX brief: **do not bring levels back** — Chitrapata is **not** tracking user performance in this product phase.

**Rationale**: Spec clarifications FR-035 / FR-035a; Out of Scope lists difficulty and learner progress.

**Alternatives considered**:
- Store but hide — rejected (YAGNI, leak risk).
- Beginner/Intermediate/Advanced public filters from UX brief — rejected by product owner (no performance tracking).

## 4. Background jobs / BullMQ

**Decision**: **In-process** admin-triggered runner with DB `FilmmakingAgentRun` record + **single-flight** lock (reject second start with 409). No Redis/BullMQ (not in repo).

**Rationale**: Matches Intelligence Center and YouTube scraper async patterns; FR-043 “use existing job infrastructure when available” — existing = in-process.

**Alternatives considered**:
- Introduce BullMQ/Redis — rejected for MVP (new infra).
- Always-on cron discovery — optional later; MVP is admin-triggered.

## 5. Public playback UX

**Decision**: Department library **modal** (lazy YouTube/Vimeo iframe) **plus** shareable `/filmmaking/video/:slug` page with same player/metadata. Mirror a11y patterns from `MovieDetailPage` trailer/full-movie modals.

**Rationale**: Spec clarification.

**Alternatives considered**: Modal-only or page-only — rejected.

## 6. Classification pipeline

**Decision**: Deterministic filters first (entertainment keywords, language heuristics, trusted-channel boost), then optional AI classification via existing project AI patterns **if** already wired; otherwise rule-based department/topic scoring from title/description/topic keyword maps for MVP, with AI as enhancement behind the same evidence schema. Never invent URLs/creators. **Never assign difficulty.** Output → `PENDING_REVIEW`.

**Rationale**: Spec prefers deterministic services; AI must not fabricate facts. Shipping requires reviewable candidates even if LLM is unavailable.

**Alternatives considered**:
- Fully autonomous multi-agent swarm — rejected (spec).
- Auto-approve high scores — rejected (human gate).

## 7. Trusted sources & priority

**Decision**: `FilmmakingEducationalSource` table + `FilmmakingSourcePriority` (or `authorityLevel` Int on source + seed config table for category defaults). Seed industry academies, established educators, film-scoring channels. Discovery prefers channel IDs / site associations when known; otherwise query boost by matching channel name to registry.

**Rationale**: Spec FR-019–022; configurable priorities not hard-coded in scorers.

## 8. Manual admin submit

**Decision**: Admin POST URL → parse allowlist (YouTube/Vimeo) → fetch metadata via Data API when YouTube → create `PENDING_REVIEW` or duplicate error.

**Rationale**: Spec clarification; enables Vimeo entries without Vimeo discovery API in MVP.

## 9. Embed allowlist

**Decision**: Build iframe `src` only from known templates (`youtube.com/embed/{id}`, `player.vimeo.com/video/{id}`). Reject arbitrary URLs.

**Rationale**: FR-032 security.

## 10. Search & homepage integration

**Decision**: Extend `/api/search` with filmmaking bucket (APPROVED only). Homepage “Learn Filmmaking” section fetches small approved sample via public API; empty-safe (CTA + copy, no fake cards).

**Rationale**: FR-008, FR-009; constitution home order — add without removing differentiators.

## 11. Dist/src drift

**Decision**: Implement filmmaking routes and schema in **source** (`apps/api/src`, `packages/database/prisma/schema.prisma`). Treat any `dist/` filmmaking stubs as non-authoritative; do not depend on them.

**Rationale**: Dev server runs `tsx watch src/main.ts`; workspace schema is source of truth.

## 12. LMS future-proofing

**Decision**: Keep video/topic/department IDs stable; do not add learning-path, progress, quiz, or certificate tables in MVP. Document extension point in data-model notes.

**Rationale**: FR-045 / FR-035a out of MVP build; no learner performance tracking.

## 13. Public UX simplicity vs internal taxonomy

**Decision**: **Two layers.** Internal: fine-grained `FilmmakingTopic` seeds for agent classification, admin filters, and optional secondary public filter. Public landing `/filmmaking`: hero + four department cards (+ optional Featured ~4–8) — **no** topic dump, jargon walls, or full libraries. Department pages: craft header, search, **Recommended / Latest** (or equivalent simple sort), paginated cards; avoid presenting every seeded topic as the primary UI.

**Rationale**: Spec FR-002 / FR-002a / FR-004 / FR-015 / FR-015a — curated film-school feel, not “YouTube search inside Chitrapata.”

**Alternatives considered**:
- Expose full topic chip wall on every department page — rejected as primary MVP UX (overwhelming; internal taxonomy leak).
- START HERE / skill-path chips keyed to difficulty — rejected (no difficulty / no performance tracking).

## 14. Quality over quantity

**Decision**: Discovery and review practice prefer **quality caps** roughly **20–40** high-quality approved resources per Script Writing / Direction / Cinematography and **~15–30** for Music Composition—not thousands of indiscriminate results. Soft operational targets (admin/agent guidance + review discipline), not hard schema quotas that auto-block inserts.

**Rationale**: Spec FR-022a; trusted-first discovery (FR-022).

**Alternatives considered**: Maximize catalogue size for vanity metrics — rejected.

## 15. StudioBinder and similar educators

**Decision**: Use as **reference** for concepts worth teaching and reputable channel patterns. Seed/registry may include such educators as trusted sources when appropriate. **Do not** copy StudioBinder (or other) site design, articles, copyrighted text, or course content—only curate/link/embed original permitted resources.

**Rationale**: Spec FR-022b; constitution / copyright constraints.

**Alternatives considered**: Mirror curriculum structure page-for-page — rejected (copyright + brand dilution).
