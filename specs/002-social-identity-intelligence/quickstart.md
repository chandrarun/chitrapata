# Quickstart: Social Identity Intelligence

## Prerequisites

- PostgreSQL running; `DATABASE_URL` set
- API + web: `pnpm dev` from repo root
- Optional: `TMDB_API_KEY`, `GOOGLE_CSE_API_KEY`, `GOOGLE_CSE_CX` for richer discovery

## Migrate

```bash
pnpm --filter @chitrapata/database exec prisma migrate deploy
# or during dev:
pnpm --filter @chitrapata/database exec prisma migrate dev
```

## Discover + verify one person

```bash
# Admin trigger (API running)
curl -X POST http://127.0.0.1:3001/api/admin/social/discovery/person/<PERSON_UUID>
curl -X POST http://127.0.0.1:3001/api/admin/social/reverify/person/<PERSON_UUID>

# Or CLI (uses same intelligence services)
pnpm --filter @chitrapata/database research:person-social -- --id=<uuid>
```

## Public check

```bash
curl http://127.0.0.1:3001/api/people/<slug>/social-accounts
```

## Admin UI

Open `/admin/social` — dashboard, needs-review queue, candidate detail with evidence.

## Tests

```bash
pnpm --filter @chitrapata/intelligence test -- social
```

## Invariant reminder

`DISCOVERED ACCOUNT ≠ OFFICIAL ACCOUNT` — search/CSE/TMDB alone never yields `VERIFIED_OFFICIAL`.
