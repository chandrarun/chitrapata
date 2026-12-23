# Data Model: YouTube URL Scraper with Movie Verification

**Feature**: 006-youtube-url-scraper  
**Date**: 2026-10-03  
**Updated**: Intelligence year kickstart + live progress

## Overview

No new Prisma models. Scraper reads `Movie`, writes `Video` FULL_MOVIE PENDING. Live kickstart state uses **progress/stop files** plus an in-memory API run handle.

## Reused: `Movie` / `Video`

Unchanged from prior data-model (missing-only eligibility; PENDING insert; approve gate). Intelligence year filter: `Movie.year = :year` AND missing-only rules.

## Logical: Scraper run (API)

| Field | Notes |
|-------|-------|
| `runId` | UUID for the kickstart |
| `status` | `running` \| `completed` \| `failed` \| `stopped` |
| `year` | Required for Intelligence |
| `dryRun` | Preview mode |
| `limit` | Optional cap |
| `startedAt` / `finishedAt` | Timestamps |
| `pid` | Optional child process id |

## Logical: Progress snapshot (file + API)

**Path**: `docs/youtube-url-scraper-progress.json`

| Field | Notes |
|-------|-------|
| `runId` | Matches API run |
| `status` | `running` \| `completed` \| `failed` \| `stopped` |
| `year` | Catalogue year |
| `dryRun` | bool |
| `headed` | bool |
| `index` | 1-based current film (0 if not started) |
| `total` | Eligible count for this run |
| `currentMovie` | `{ id, titleEn, year }` or null |
| `phase` | `starting` \| `searching` \| `verifying` \| `writing` \| `idle` |
| `recentOutcomes` | Last ≤10 `{ movie, year, outcome, reason?, videoId? }` |
| `counters` | processed, verified, written, rejected, missing, blocked, failed |
| `updatedAt` | ISO |

## Logical: Stop flag (file)

**Path**: `docs/youtube-url-scraper.stop`

- Presence ⇒ cooperative stop after current film
- Removed when a new run starts

## Report file (final)

**Path**: `docs/youtube-url-scraper-report.json`  
Add `stopped: boolean`, `year` required for Intelligence-originated runs when applicable.

## Relationships

```text
Admin (year) ──start──▶ API run ──spawn──▶ Python scraper
                              │                │
                              │                ├─ progress.json (per film)
                              │                ├─ stop file (cooperative)
                              │                └─ report.json (final)
                              └─ status poll ◀── UI (current + n/N + recent)
```

## State transitions

```text
idle ──POST start(year)──▶ running ──complete──▶ completed
                         │
                         ├──POST stop──▶ (finish current) ──▶ stopped
                         └──error──▶ failed
```
