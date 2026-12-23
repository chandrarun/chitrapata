# Source registry

Prisma model: `Source` (+ `SourceAlias`, `SourceRateLimit`).

Editable via:

- Admin UI Sources table
- `GET/POST/PATCH /api/intelligence/sources`

Seed: `pnpm db:seed:intelligence` (idempotent upsert).

Fields: name, url, type, priority, reliabilityScore, official, verified, language, active, crawlAllowed, robotsCheckedAt, lastCheckedAt, lastSuccessAt, lastFailureAt.

Rate limits are per-source. Respect robots.txt and API quotas. Do not store full copyrighted articles — URL + short evidence snippet + content hash only.
