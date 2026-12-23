# Implementation Plan: Agent Catalogue Update Notifications

**Branch**: `011-agent-notifications` | **Date**: 2026-10-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/011-agent-notifications/spec.md`

## Summary

Add **admin-only** in-app notifications for meaningful, successfully persisted catalogue and news outcomes from the existing News Agent / catalogue enrichment path (and for `NEW_MOVIE` when a movie is **approved to PUBLIC**). Persist shared notification events once in PostgreSQL with unique deduplication keys, track **per-admin read state**, expose list/unread/mark-read APIs under `requireAdmin`, and add a toolbar bell (beside search) with popover + badge. Refresh via modest polling + window focus (no WebSocket/SSE today). **No second agent scheduler.** Emission failures must not crash the API or stop news processing; use idempotent create + a lightweight durable retry/outbox row when emit fails after a successful entity write.

## Technical Context

**Language/Version**: TypeScript 5.x (Node.js ESM, React 18)

**Primary Dependencies**: Express (`apps/api`), Prisma / `@chitrapata/database`, `@chitrapata/intelligence` (newsRunner, catalogueEnrichment, newsScheduler), React + Zustand auth + Lucide icons (`apps/web`), existing `requireAdmin` / `authStore`

**Storage**: PostgreSQL via Prisma — new `Notification` (+ enum types) and `NotificationRead` (per `AdminUser`); optional `NotificationOutbox` for failed emits; extend `NewsAgentRun` with notification counters

**Testing**: `tsx --test` in `packages/intelligence` for emission/dedupe helpers; API route tests or pure auth/scope helpers where harness is light; web behavior covered by manual quickstart + focused unit tests if present

**Target Platform**: Admin-authenticated web UI + API; agent continues on existing ~10-minute schedule

**Project Type**: Monorepo web app (api + web + intelligence + database packages)

**Performance Goals**: Unread-count endpoint cheap (indexed); list paginated newest-first; poll interval ~45–60s while admin session active + refresh on focus (not every 10s)

**Constraints**: Admins only; `NEW_MOVIE` only on PUBLIC transition; no notify on pending create / reject / duplicate / failed write / unchanged; no email/SMS/push; no second scheduler; do not trust client-supplied admin id

**Scale/Scope**: Operator notification volume tied to agent runs (~10 min) + approve actions; shared events × small number of admins for read rows

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Constraint | Status | Notes |
|------------------------|--------|-------|
| I. Kannada-First | Pass | User-facing empty/error labels can use existing i18n; categories may stay English codes with Kannada-friendly titles in copy |
| II. Data-Separated UI | Pass | Bell/popover consume notification API; no hard-coded sample feed in production |
| III. Differentiator First | Pass | Surfaces catalogue/lifecycle updates for operators without replacing public differentiators |
| IV. Mobile-First PWA | Pass | Bell + popover must work in existing mobile header; poll cleanup on unmount |
| V. Accessible craft | Pass | Accessible name, tooltip, keyboard, focus trap/dismiss for popover |
| Backend out of scope until requested | Justified | Spec explicitly requires agent emission + API + admin UI |
| Mock/scrape | Pass | No new scrape; notifications reference existing entities/images only |

**Post-Phase 1 re-check**: Pass. Design uses PostgreSQL (existing store), admin auth, polling (no new realtime infra), emission hooks on existing agent + approve paths.

## Project Structure

### Documentation (this feature)

```text
specs/011-agent-notifications/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── notifications-api.md
└── tasks.md                 # /speckit-tasks (not this command)
```

### Source Code (repository root)

```text
packages/database/prisma/
├── schema.prisma                 # Notification*, NotificationRead, optional Outbox; NewsAgentRun counters
└── migrations/…

packages/intelligence/src/
├── notifications/
│   ├── emit.ts                   # idempotent emit + dedupe key builders
│   ├── categories.ts             # category constants / meaningful-change mapping
│   └── emit.test.ts
├── agent/catalogueEnrichment.ts  # emit after meaningful enrich (not pending create)
├── agent/newsRunner.ts           # emit IMPORTANT_CINEMA_NEWS after trusted create
└── agent/newsScheduler.ts        # map notification counters onto NewsAgentRun / status

apps/api/src/
├── routes/notifications.ts       # GET list, unread-count, PATCH read / read-all
├── routes/admin.ts               # emit NEW_MOVIE on publication approve
└── main.ts                       # mount /api/admin/notifications (or /api/notifications under requireAdmin)

apps/web/src/
├── components/layout/Header.tsx  # bell beside search when admin
├── components/notifications/     # NotificationBell, NotificationPopover
├── api/hooks.ts or notifications hooks  # poll unread + list
└── stores/authStore.ts           # gate UI on admin session (existing)
```

**Structure Decision**: Emission helpers live in `packages/intelligence` (same place as agent writes). HTTP routes in `apps/api` under admin auth. UI in header + small notification components. No new package/app.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Separate Notification + NotificationRead tables | Spec requires shared events + per-admin read state | Duplicating full notification rows per admin wastes storage and breaks dedupe |
| Optional NotificationOutbox | Spec requires recoverability when entity write succeeds but emit fails | Fire-and-forget loses notifications on transient DB errors |
| Polling instead of WebSocket | No existing realtime channel | Adding WS/SSE is heavier than needed for ~10-minute agent cadence |
