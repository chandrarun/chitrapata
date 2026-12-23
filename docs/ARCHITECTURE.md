# Architecture — Phase 1

## Brand

ಚಿತ್ರಪಟ — Chitrapata. Positioning: ಸಿನಿಮಾದಿಂದ ಪ್ರೇಕ್ಷಕರಿಗೆ / Connecting Cinema to Audience.

## Boundaries

```text
apps/web  →  HTTP /api  →  apps/api  →  Prisma  →  PostgreSQL
```

- Server state: TanStack Query
- Client UI state: Zustand (language only in Phase 1)
- Validation: Zod (shared types package + API)
- Content language (kn/en fields) is separate from UI language (i18next)

## Future phases (not implemented)

- Phase 2: Auth + Filmmaker identity
- Phase 3–5: Community / network / projects
- Phase 6–8: Cinema Intelligence Agent + knowledge graph

Reserve tables/docs only; do not implement premature community/AI tables beyond Source attribution fields already on News.
