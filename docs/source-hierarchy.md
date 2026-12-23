# Source hierarchy

Configurable weights live in `IntelligenceConfig` (`source_weights`) and defaults in `packages/intelligence/src/config/sourceWeights.ts`.

| Level | Types | Role |
|------:|-------|------|
| 1 | `OFFICIAL_PRODUCTION`, `OFFICIAL_MOVIE`, `OFFICIAL_SOCIAL`, `OFFICIAL_PERSON`, `OFFICIAL_DISTRIBUTOR`, `OFFICIAL_EXHIBITOR`, `OFFICIAL_THEATRE` | Highest priority; can establish Chitrapata canonical release date when cross-checked |
| 2 | `KFCC`, `KARNATAKA_CHALANACHITRA_ACADEMY`, `BIFFES`, `GOVERNMENT`, `CBFC` | Institutional — attribute-specific (e.g. CBFC → certification) |
| 3 | `NEWS_PUBLICATION` | Discovery + cross-check; never silently override Level 1 |
| 4 | `STRUCTURED_DATABASE` (TMDB, IMDb, Wikidata) | Evidence providers only — discovery, IDs, cast/crew, provisional dates |
| 5 | `DISCOVERY_ONLY` (Google News RSS, Google CSE) | Candidates for current-year productions; cannot mark a fact `CONFIRMED` alone |

## Release date ownership

**Chitrapata owns the canonical release date** (`Movie.verifiedReleaseDate`). External providers, including TMDB, are evidence providers only. No single external database is authoritative.

The Cinema Intelligence Agent discovers, cross-checks, verifies, and continuously updates release dates via `decideReleaseDateUpdate()`:

| Action | When |
|--------|------|
| `set_canonical` | Primary/official hierarchy establishes or confirms `verifiedReleaseDate` |
| `set_provisional` | Evidence-only source fills empty `releaseDate` (working date) |
| `propose` | External claim differs from provisional or canonical — editorial review |
| `conflict` | Official source disagrees with existing canonical — never silent overwrite |
| `ignore` | Claim matches existing date — store evidence only |

Do not skip verification because a source “looks” authoritative.