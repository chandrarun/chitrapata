# Research: Social Identity Intelligence

**Feature**: 002-social-identity-intelligence  
**Date**: 2026-09-29

## R1 — Job runner: BullMQ vs existing AgentRun

**Decision**: Use existing in-process `AgentRun` + API/scheduler triggers; define kebab-case job names for future BullMQ.

**Rationale**: No BullMQ/Redis dependency in the monorepo; monthly/daily intelligence already uses setInterval + AgentRun.

**Alternatives considered**: Add BullMQ now (extra infra, blocks delivery); only CLI scripts (no admin trigger UX).

## R2 — Persist candidates: new models vs Evidence-only

**Decision**: Add `PersonSocialAccount`, `SocialAccountEvidence`, `SocialAccountVerificationHistory`, `SocialAccountHandleHistory`, `ProfileClaim`, config in `IntelligenceConfig`.

**Rationale**: Spec requires first-class accounts, append-only history, handle changes, and public projection separate from internal evidence.

**Alternatives considered**: Only extend Person URL columns (insufficient); only polymorphic Evidence (awkward for multi-account UI and uniqueness).

## R3 — Provider data sources (compliance)

**Decision**: Providers discover via (1) Wikidata properties, (2) existing Person/website fields, (3) optional Google CSE when keys exist, (4) official website link extraction when crawlAllowed Source exists. No login scrape, no CAPTCHA bypass.

**Rationale**: Matches `research-person-social.ts` rules and platform ToS constraints.

**Alternatives considered**: Unofficial Instagram scrapers (rejected); treating TMDB links as verified (rejected — discovery only).

## R4 — Scoring storage

**Decision**: Default weights/thresholds in code; override via `IntelligenceConfig` key `social_verification`.

**Rationale**: Spec requires admin-configurable weights without hard-coding permanently; IntelligenceConfig already stores JSON.

## R5 — Relationship to legacy CLI

**Decision**: Port verification rules into `@chitrapata/intelligence/social/*`; keep CLI as thin wrapper calling the same services; sync `VERIFIED_OFFICIAL` URLs onto Person flat columns for backward compatibility.

**Rationale**: Avoid two pipelines; existing enrich scripts remain useful.

## R6 — Public display policy

**Decision**: Public API returns `VERIFIED_OFFICIAL` always; `LIKELY_OFFICIAL` only if `publicDisplayApproved` (or admin flag) is set — default off.

**Rationale**: Spec: official badge only for VERIFIED_OFFICIAL; likely needs explicit editorial publish.

## R7 — Unique constraints with nullable platformUserId

**Decision**: `@@unique([platform, platformUserId])` where platformUserId present; additional `@@unique([platform, profileUrl])` or normalized URL unique partial discipline in app layer; normalize URLs before insert.

**Rationale**: Prisma unique on nullable columns allows multiple nulls in PostgreSQL; URL uniqueness prevents duplicate candidates without ids.

## R8 — AI assistance

**Decision**: Optional AI assist returns structured JSON citing evidence IDs; never creates evidence rows without a source URL/source type; defaults recommendation to NEEDS_REVIEW when confidence mid-band.

**Rationale**: Spec FR-018.
