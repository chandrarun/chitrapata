# Research: Intelligence Center Ops

**Feature**: `012-intelligence-center-ops`  
**Date**: 2026-10-11

## Decision 1: Three-lane Center layout

**Decision**: Reorganize `IntelligenceCenterPage` into Daily ops → Catalogue → Adjacent without splitting into multiple routes.

**Rationale**: Single ops hub already exists; multi-route would fragment morning workflow.

**Alternatives considered**: Separate `/admin/intelligence/news` pages (rejected — more navigation); tabs only (rejected — hides concurrent status).

## Decision 2: Publication gate for daily creates

**Decision**: Set `publicationStatus: 'PENDING_REVIEW'` on `dailyRunner` movie creates. Monthly and news catalogue already set pending.

**Rationale**: Prisma default is `PUBLIC`; omitting the field leaks daily creates to public catalogue/search.

**Alternatives considered**: Change schema default to PENDING_REVIEW (rejected — would affect admin/manual creates and seed assumptions); keep daily PUBLIC for “today’s releases” (rejected — trust risk).

## Decision 3: Scraper demotion, not deletion

**Decision**: Wrap YouTube URL Scraper in a collapsed Advanced `<details>` under Catalogue; keep API.

**Rationale**: Spec requires Full Movie Agent as primary path; scraper still useful for ops without Python-path removal.

## Decision 4: Social discovery UI

**Decision**: Add “Discover accounts” on Social Intelligence person/account detail calling `POST /admin/social/discovery/person/:personId`.

**Rationale**: API exists; UI gap was the only blocker.

## Decision 5: Stub quarantine

**Decision**: Set all `JOB_REGISTRY` entries `enabled: false` and document in `ARCHITECTURE.md` that production agents are `@chitrapata/intelligence` + Intelligence Center.

**Rationale**: Deleting the tree risks import breakage (`aiReviewStore`, exports); quarantine is safer.

## Decision 6: Scheduler guidance

**Decision**: Document in quickstart + Center helper copy; do not change production scheduler env defaults in this feature unless already misaligned.

**Rationale**: FR-010 is operator guidance; changing schedules is an ops/env concern.
