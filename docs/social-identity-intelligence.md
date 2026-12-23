# Social Identity Intelligence

Evidence-first discovery and verification of official social accounts for Kannada cinema professionals on Chitrapata.

## Core invariant

```text
DISCOVERED ACCOUNT  ≠  OFFICIAL ACCOUNT
```

An account becomes `VERIFIED_OFFICIAL` only when independent primary/official evidence supports ownership. Search results, fan pages, TMDB/IMDb/Wikipedia alone never suffice.

## Pipeline

```text
Person → aliases → discovery (providers) → candidates (UNVERIFIED)
      → evidence collection → scoring → verification decision
      → public display (badge only for VERIFIED_OFFICIAL)
```

## Architecture

| Layer | Location |
|-------|----------|
| Prisma models | `packages/database/prisma/schema.prisma` |
| Scoring / providers / discovery | `packages/intelligence/src/social/` |
| Public API | `GET /api/people/:slug/social-accounts` |
| Admin API | `/api/admin/social/*` |
| Person UI | `OfficialSocial` on person detail |
| Admin UI | `/admin/social` |
| Spec | `specs/002-social-identity-intelligence/` |

Providers implement `SocialProvider` (`discoverAccounts`, `getAccountDetails`, `validateAccount`) for Instagram, Facebook, YouTube, X, Threads, Website. Implementations use permitted public metadata, Wikidata/structured fields, and configured search — never CAPTCHA bypass, private scrapes, or unauthorized APIs.

## Scoring

Configurable via `IntelligenceConfig` key `social_verification` (defaults in `social/config.ts`).

- Primary types (`PRIMARY` / `OFFICIAL`) required for automatic `VERIFIED_OFFICIAL`
- Weak-only accumulation cannot promote to verified official
- Thresholds: 90+ verified (with primary), 70–89 likely, 40–69 needs review, &lt;40 unverified

## Jobs

Named for AgentRun / future BullMQ: `social-discovery`, `social-account-validation`, `social-evidence-collection`, `social-identity-resolution`, `social-verification`, `social-account-health`, `social-handle-change-detection`, `social-review-notification`.

Health checks run daily (~04:00 IST) via the API scheduler.

## Claim profile

`ProfileClaim` model + admin create/list exist. Submitting URLs never auto-verifies. Public “Claim this profile” UX is stubbed on the person page.

## Gallery

Verified social identity does **not** grant image republication rights. Gallery assets keep separate copyright / license / permission fields.

## Security & privacy

No passwords, private credentials, DMs, or private post content are collected. Public APIs omit evidence and claim PII.

## Quick commands

See [quickstart](../specs/002-social-identity-intelligence/quickstart.md).
