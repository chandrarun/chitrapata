# Monthly run

Target period is always explicit: `{ targetYear, targetMonth }`.

Discovers:

1. Films released that month
2. Films announced that month
3. Production-status changes that month
4. Future-release films that received updates that month

This maintains the **Kannada cinema knowledge base**, not a one-shot “month list”.

## Process

1. Discover (TMDB + configured publications)
2. Create `FilmCandidate` (not direct Movie insert)
3. Resolve entities / classify Kannada
4. Compare DB vs discovered → `ChangeRecord`
5. Detect `Conflict`
6. Score confidence → `AIUpdate` / auto-approve safe fields
7. Generate monthly report on `AgentRun`
8. Audit trail via Evidence + AgentRun

Idempotent: re-running the same month updates candidates; does not duplicate movies (tmdbId / entity match).

Failed sources are recorded; the run continues (`PARTIAL` if some work succeeded).

## Schedule (env)

| Variable | Values | Meaning |
|----------|--------|---------|
| `INTELLIGENCE_INTERVAL_DAYS` | `10` or `30` | Days since last successful/partial run before the next auto-run |
| `INTELLIGENCE_HOUR_UTC` | `0`–`23` | UTC hour window when the scheduler may start a run |
| `INTELLIGENCE_RUN_ON_STARTUP` | `true` / `false` | Run once when the API boots (use for first-time setup) |
| `INTELLIGENCE_SCHEDULER_ENABLED` | `true` / `false` | Master switch for the background scheduler |
