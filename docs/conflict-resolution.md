# Conflict resolution

When two sources disagree (e.g. release date 15 Oct vs 22 Oct):

1. Create `Conflict` (`OPEN`)
2. Create `AIUpdate` with status `CONFLICTED`
3. Do not pick a winner automatically

Admin resolves via `POST /api/intelligence/conflicts/:id/resolve` with chosen value or dismiss.

Statuses: `OPEN` → `UNDER_REVIEW` → `RESOLVED` | `DISMISSED`
