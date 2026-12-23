# Chitrapata Cinema Intelligence Agent

Internal identifier: `ChitrapataCinemaIntelligenceAgent`

Brand: **ಚಿತ್ರಪಟ — Chitrapata** · Cinema to Audience

This is a **data intelligence and verification system**, not an article-writing bot.

## Pipeline

```
DISCOVERY → IDENTIFICATION → PRIMARY SOURCE VERIFICATION
  → SECONDARY CROSS-CHECK → STRUCTURED EXTRACTION
  → ENTITY RESOLUTION → CHANGE DETECTION → CONFLICT DETECTION
  → CONFIDENCE SCORING → UPDATE PROPOSAL
  → AUTO APPROVAL / HUMAN REVIEW → DATABASE → AUDIT LOG
```

## Package

`packages/intelligence` — deterministic services with optional LLM assistance later.

## Monthly run

- Interval: `INTELLIGENCE_INTERVAL_DAYS` — **10** or **30** (default 30)
- Preferred hour: `INTELLIGENCE_HOUR_UTC` (default 3)
- First boot: set `INTELLIGENCE_RUN_ON_STARTUP=true` to run immediately, then set `false`
- Manual: `POST /api/intelligence/run`
- Specific month: `POST /api/intelligence/run/month` with `{ targetYear, targetMonth }`

## Admin UI

`/admin/intelligence` — Chitrapata Intelligence Center

## No fabrication

If a fact cannot be verified → `UNKNOWN` / `UNVERIFIED`. Never invent titles, dates, cast, or sources.

## Related docs

- [source-hierarchy.md](./source-hierarchy.md)
- [source-registry.md](./source-registry.md)
- [verification.md](./verification.md)
- [confidence-model.md](./confidence-model.md)
- [conflict-resolution.md](./conflict-resolution.md)
- [monthly-run.md](./monthly-run.md)
- [data-model.md](./data-model.md)
