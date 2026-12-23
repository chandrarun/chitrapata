# Quickstart: Intelligence Center Ops

**Feature**: `012-intelligence-center-ops`

## Scheduler priority (operators)

| Agent | Suggested cadence |
|-------|-------------------|
| News Agent | Primary scheduled (existing interval) |
| Daily release & theatre | Primary daily phases |
| Monthly film intelligence | Slower (e.g. every 10–30 days / manual) |
| Full Movie Agent | Manual or infrequent |
| Filmmaking tutorials | Manual / weekly |
| YouTube URL Scraper | Advanced / as-needed |
| Catalogue backfill / title audit | CLI or admin API only |

## Smoke checks

1. Open `/admin/intelligence` as admin.
2. Confirm **Daily ops** is first: News status, Daily run, pending-movie count link, Needs Review.
3. Confirm **Catalogue**: Monthly + Full Movie Agent visible; scraper inside collapsed Advanced.
4. Confirm **Adjacent**: links to Filmmaking + Social.
5. Open `/admin/social`, select an account, click **Discover accounts** — expect 202/success toast or queue refresh.
6. Confirm daily create path sets `PENDING_REVIEW` (unit test or dry create in staging).

## Rollback

- Revert Intelligence Center / Social UI commits.
- Revert `dailyRunner` publicationStatus line if needed (not recommended).
