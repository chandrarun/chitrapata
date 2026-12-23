# Data Model: Full Movie Link Agent

**Feature**: 005-full-movie-agent  
**Date**: 2026-10-02

## Overview

This feature **does not introduce new persisted entities**. It reuses the Video full-movie review model from `004-youtube-full-movie` and adds an **agent run report** as a file artifact (not a DB table in v1).

## Reused: `Video` (FULL_MOVIE)

| Field | Agent write behavior |
|-------|----------------------|
| `type` | Always `FULL_MOVIE` |
| `reviewStatus` | Always `PENDING` on agent create |
| `url` | Canonical YouTube watch URL for matched video id |
| `titleEn` | Hit title (truncated); fallback `"{Movie} Full Movie"` |
| `thumbnailUrl` | YouTube hqdefault for video id |
| `channelTitle` | From search snippet when available |
| `durationSeconds` | From `videos.list` when available |
| `discoveredAt` | Set to run timestamp on create |
| `movieId` | Target catalogue movie |
| `reviewedAt` / `reviewNote` | Left null until admin acts |

### Review state machine (unchanged)

```text
(agent create) → PENDING → APPROVED   (admin approve; demotes other APPROVED)
                       ↘ REJECTED  (admin reject)
```

Agent never transitions to APPROVED or REJECTED.

### Selection rules (agent)

| Mode | Eligible movies |
|------|-----------------|
| Default / `--missing-only` | Kannada cinema films with **no** `FULL_MOVIE` in `APPROVED` or `PENDING` |
| `--refresh` (optional) | May re-search films that already have PENDING; still must not overwrite APPROVED; still must not recreate REJECTED same URL |

### Write rules

1. If hit URL already exists for this movie as `REJECTED` → skip (count `skippedRejected`).
2. If hit URL already exists as `PENDING` or `APPROVED` → skip (count `skippedExisting`).
3. Else create one PENDING `Video` (count `written`).
4. Dry-run: evaluate and log only; zero writes.

### Public visibility (unchanged)

Public movie detail includes `FULL_MOVIE` only when `reviewStatus = APPROVED`.

## Logical entity: Agent run report (file)

Not a Prisma model in v1. Serialized JSON written by the CLI after each run.

| Field | Meaning |
|-------|---------|
| `at` | ISO timestamp |
| `source` | e.g. `full_movie_agent` |
| `dryRun` | boolean |
| `missingOnly` | boolean |
| `year` | number \| null |
| `processed` | films attempted |
| `found` / `missing` / `failed` / `written` | counters |
| `skippedRejected` / `skippedExisting` | counters |
| `stoppedForQuota` | boolean |
| `sampleHits` / `sampleMissing` | truncated arrays for operator inspection |

**Path**: `docs/youtube-full-movie-agent.json`

## Relationships

```text
Movie 1──* Video (type FULL_MOVIE, reviewStatus …)
Agent run (ephemeral) ──writes──▶ Video PENDING rows
Admin ──approves/rejects──▶ Video reviewStatus
Public UI ──reads──▶ APPROVED FULL_MOVIE only
```

## Validation

- YouTube id MUST parse from `url` before write.
- Score threshold from search helper MUST reject obvious trailer/song hits (reuse 004 scoring).
- At most one new PENDING row per (movieId, url) create path; uniqueness enforced by pre-check findFirst.
