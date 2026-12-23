# Chitrapata Social Media Research Agent

Evidence-first agent for Kannada cinema people: official social profiles + portrait candidates with rights checks.

> Branding: this replaces the legacy “C2A” agent name. Person IDs are **Chitrapata** IDs (`chitrapataPersonId`; `c2aPersonId` is emitted only as a deprecated alias).

## Run

```bash
pnpm --filter @chitrapata/database research:person-social -- --name="Yash" --type=Actor
pnpm --filter @chitrapata/database research:person-social -- --id=<uuid>
pnpm --filter @chitrapata/database research:person-social -- --id=<uuid> --apply
pnpm --filter @chitrapata/database research:person-social -- --name="Rashmika Mandanna" --json-out=report.json
```

## Rules encoded

- Never invent accounts or image URLs
- CSE / username similarity alone never marks an account official
- Wikidata properties (P2003/P2002/P2013/P2397/P856) count as strong official evidence
- `--apply` only writes official profiles (confidence ≥ 0.7) and portraits with `rightsStatus: verified`

## Sources

Wikidata, Wikipedia, TMDB (optional `TMDB_API_KEY`), Google CSE candidates (optional `GOOGLE_CSE_API_KEY` + `GOOGLE_CSE_CX`).
