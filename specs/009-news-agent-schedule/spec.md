# Feature Specification: News Agent 10-Minute Schedule

**Feature Branch**: `009-news-agent-schedule`

**Created**: 2026-10-09

**Status**: Draft

**Input**: User description: "C2A — Update News Agent Schedule to Every 10 Minutes" — update the existing Kannada Cinema News Intelligence Agent so it runs immediately after storage connects, then every 10 minutes; persist every run’s status; emit structured backend logs; expose an authenticated admin status view; recover safely from lock and connection failures; verify with tests. Do not create a second agent or duplicate scheduler.

## Clarifications

### Session 2026-10-09

- Q: When the 10-minute tick fires while a news sync is still running, should the agent simply skip that tick, or queue exactly one catch-up run after the active run finishes? → A: Skip the tick (no catch-up / deferral); log the skip and do not start a concurrent run.
- Q: When a scheduled tick is skipped because another run holds the lock, must the system always write a durable SKIPPED run record, or is a structured log entry enough? → A: Always persist a SKIPPED run record for lock-skipped ticks (and log it).
- Q: If NEWS_AGENT_INTERVAL_MINUTES is missing or invalid at startup, should the backend keep serving the site with the news agent disabled, or treat the misconfiguration as a hard startup failure for the whole process? → A: App stays up; news agent stays disabled; clear config error is logged.
- Q: For this feature, must we add or expose an authenticated manual “run now” control, or only protect such a control if it already exists while focusing delivery on schedule, run records, logs, and status? → A: Out of scope to add a new manual run control; protect existing manual controls if present; same lock/SKIPPED/status rules apply.
- Q: How many recent news-agent runs should the status history return by default when the caller does not request a page size? → A: 25 most recent runs.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Fresh news every 10 minutes (Priority: P1)

As Chitrapata operations, I want the existing News Agent to synchronize Kannada cinema sources immediately when the backend is ready, then every 10 minutes thereafter, so the site stays current without manual runs or a second agent.

**Why this priority**: The acceptance criterion is that the existing agent starts immediately and attempts synchronization every 10 minutes. Without a correct schedule, news freshness and operational trust fail.

**Independent Test**: Enable the agent with a 10-minute interval; after backend readiness, confirm one run starts promptly, then confirm the next eligible run is scheduled ~10 minutes later, with no second scheduler created on reload.

**Acceptance Scenarios**:

1. **Given** the News Agent is enabled and the interval is configured to 10 minutes, **When** the backend becomes ready (storage connected), **Then** the first synchronization starts immediately without waiting a full interval.
2. **Given** a successful or finished first run, **When** time advances by the configured interval, **Then** a subsequent scheduled synchronization is attempted.
3. **Given** the agent is enabled during development reloads, **When** the backend reloads, **Then** only one scheduler remains active (no duplicate timers or overlapping schedulers).
4. **Given** a run is still active when the next interval fires, **When** the scheduler would start another run, **Then** that tick is skipped (no catch-up run is queued), a SKIPPED run record is persisted, the skip is logged, and no overlapping execution occurs.
5. **Given** the interval is read from environment configuration, **When** the backend starts with a valid interval of 10, **Then** that configured value is accepted and used (not hardcoded in business logic).
6. **Given** the interval is missing or invalid, **When** the backend starts, **Then** the application continues serving, the news agent remains disabled, and a clear configuration error is logged (no silent fallback interval).

---

### User Story 2 - Every run leaves an auditable record (Priority: P1)

As an operator, I want every agent execution (startup, scheduled, or manual) to leave a durable status record with totals and per-source outcomes, so I can diagnose failures and prove the agent is working.

**Why this priority**: Without persisted run status, schedule changes cannot be verified in production and partial source failures are invisible.

**Independent Test**: Trigger a run; confirm a RUNNING record appears at start and is updated to a terminal status (SUCCESS, PARTIAL_SUCCESS, FAILED, or SKIPPED) with counts and source results when finished.

**Acceptance Scenarios**:

1. **Given** a synchronization begins, **When** execution starts, **Then** a run record is persisted with status RUNNING, a unique run identifier, trigger type, and start time (UTC).
2. **Given** a run completes, **When** processing finishes successfully for all attempted sources, **Then** the same record is updated to SUCCESS with completion time, duration, and processing totals.
3. **Given** some sources succeed and others fail, **When** the run finishes, **Then** the record status is PARTIAL_SUCCESS and failed sources appear in the source results with error summaries (no secrets).
4. **Given** a run cannot start because another run holds the distributed lock, **When** the attempt is skipped, **Then** a durable SKIPPED run record is persisted (with trigger type and UTC timestamps), the skip is logged with the run identifier, and overlapping work does not proceed.
5. **Given** an unexpected exception during a run, **When** the failure is handled, **Then** the run is finalized to FAILED (or equivalent terminal status) whenever possible rather than left RUNNING indefinitely.

---

### User Story 3 - Operators see live agent health (Priority: P2)

As an authenticated admin, I want a status endpoint that reports whether the agent is enabled, whether a run is active, the configured interval, last-run summary, next run time when known, and recent run history, so I can monitor and troubleshoot without reading raw logs alone.

**Why this priority**: Schedule and persistence only deliver operational value if operators can observe them consistently with the scheduler’s real state.

**Independent Test**: Call the protected status API after a run; compare `enabled`, `running`, `intervalMinutes`, last-run fields, and history against the persisted run records and current scheduler state.

**Acceptance Scenarios**:

1. **Given** an authenticated admin with permission, **When** they request agent status without a custom page size, **Then** they receive enabled flag, running flag, configured interval minutes, last run status/times/summary, next scheduled time when known, and the **25** most recent runs (or fewer if fewer exist).
2. **Given** an unauthenticated or unauthorized caller, **When** they request operational status (or an existing manual-run control if present), **Then** access is denied per existing auth conventions.
3. **Given** the last run and scheduler state, **When** status is returned, **Then** values come from the live store and scheduler (not hardcoded sample payloads).

---

### User Story 4 - Failures do not take down the site (Priority: P2)

As Chitrapata, I want synchronization failures, disabled/misconfigured agent settings, temporary storage outages, and stale locks after a crash to be handled safely so readers can still use the application while the agent recovers.

**Why this priority**: News sync is important but must not jeopardize site availability.

**Independent Test**: Simulate a source failure, disabled agent, and stale lock; confirm the app continues serving and the agent recovers or skips safely with logs.

**Acceptance Scenarios**:

1. **Given** one or more sources fail during a run, **When** the run ends, **Then** the application continues serving and the run is not marked SUCCESS if source processing failed.
2. **Given** the agent is disabled or the interval is missing/invalid, **When** the backend starts, **Then** the application remains operational, the news agent does not schedule or run unsafe work, and a clear configuration error is logged when misconfigured.
3. **Given** a previous process crashed while holding the distributed lock, **When** a new process starts, **Then** the stale lock is recovered gracefully so future runs can proceed.
4. **Given** temporary storage unavailability, **When** connection fails, **Then** the failure is logged and retry follows the existing connection strategy without crashing the process.

---

### Out of Scope

- Adding a new authenticated manual “run now” control or admin UI for triggering runs (existing controls, if any, remain and must stay auth-protected and lock-safe).
- Changing news source selection, filtering, or entity-linking behavior beyond what scheduling/status/logging require.
- Browser- or React-driven scheduling of the news agent.

### Edge Cases

- A single run exceeds 10 minutes: the next tick must not start a second concurrent run; it skips that tick (no deferred catch-up) until a later interval fires after the lock is free.
- Development hot-reload or multiple worker boots: only one scheduler registration must remain active for the process lifecycle conventions already used by the project.
- All sources fail: status is FAILED (not SUCCESS or PARTIAL_SUCCESS).
- Zero sources configured or all skipped upstream: status and logs must still finalize the run with accurate zero/skip totals.
- Manual trigger while a scheduled run is active: must respect the same lock, persist SKIPPED for the blocked attempt when applicable, and not overlap.
- Restart after a successful run: must not create duplicate news events/articles for identical source items.
- Log and error fields must never include credentials, access tokens, or sensitive request headers; article full bodies must not be logged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST update the existing Kannada Cinema News Intelligence Agent only; it MUST NOT introduce a second news agent or a duplicate independent scheduler.
- **FR-002**: System MUST read the synchronization interval from environment configuration (`NEWS_AGENT_INTERVAL_MINUTES`, with enable and run-on-start flags such as `NEWS_AGENT_ENABLED` and `NEWS_AGENT_RUN_ON_START`) rather than hardcoding the interval in scheduling logic.
- **FR-003**: System MUST validate the interval at startup; if the interval is missing or invalid, the news agent MUST remain disabled, a clear configuration error MUST be logged, and the rest of the application MUST continue serving (no hard process failure and no silent fallback to a default interval).
- **FR-004**: When enabled with run-on-start, System MUST start the first synchronization immediately after the agent’s storage connection is ready.
- **FR-005**: System MUST attempt subsequent synchronizations on the configured interval (target: every 10 minutes) from the backend process, not from the browser or React client.
- **FR-006**: System MUST prevent overlapping runs using the Postgres; if a run holds the lock, later interval triggers MUST skip that tick (no catch-up/deferral queue), MUST persist a durable SKIPPED run record, MUST log the skip with that run identifier, and MUST NEVER execute concurrently.
- **FR-007**: System MUST ensure the recurring scheduler is initialized only once per intended process lifecycle so development reloads do not register multiple schedulers.
- **FR-008**: System MUST continue serving the application when synchronization fails, when the agent is disabled, or when configuration is invalid.
- **FR-009**: System MUST reuse the existing News Agent run status model if present, or create an equivalent durable run record, capturing at least: run identifier, trigger type (STARTUP, SCHEDULED, MANUAL), status (RUNNING, SUCCESS, PARTIAL_SUCCESS, FAILED, SKIPPED), started/completed times, duration, source attempt/success/failure counts, discovery/processing totals (items discovered/processed, new articles, new/updated events, new confirmations, duplicates, rejected), error summary, and per-source results (name, status, times, items fetched/processed, error message).
- **FR-010**: System MUST persist a RUNNING record when execution begins and update that same record when execution finishes or fails; timestamps MUST be UTC; error details MUST omit secrets.
- **FR-011**: System MUST emit structured backend logs for run start, run completion (status, duration, totals), per-source success and failure, skipped runs due to lock, retries and exhausted retries, always including the run identifier for that execution.
- **FR-012**: Structured logs MUST NOT include full article bodies, secrets, or sensitive request headers; System MUST reuse the existing logger if available.
- **FR-013**: System MUST expose or extend an authenticated admin status interface returning: enabled, currently running, configured interval minutes, last run start/completion, last run status and summary, next scheduled run time when known, and recent run history defaulting to the **25** most recent runs when no page size is specified (callers MAY request a different limit later if the interface already supports it).
- **FR-014**: Operational status details MUST be protected by existing authentication and authorization conventions. If a manual execution control already exists, it MUST remain protected by the same conventions and MUST obey the same lock / SKIPPED / run-record rules; this feature MUST NOT require adding a new manual “run now” control.
- **FR-019**: Adding a new authenticated manual “run now” action is OUT OF SCOPE for this feature; STARTUP and SCHEDULED triggers are the required delivery paths (MANUAL remains a valid trigger type only for any pre-existing control).
- **FR-015**: Scheduler initialization MUST occur only after storage is connected; stale distributed locks after crashes MUST be recoverable; temporary storage outages MUST log and retry per existing connection strategy.
- **FR-016**: System MUST NOT mark a run SUCCESS when source processing failed; MUST use PARTIAL_SUCCESS when some sources succeed and others fail; MUST finalize every run when possible even if an exception occurs.
- **FR-017**: Restarting the backend and re-running synchronization MUST NOT duplicate already-ingested events/articles for the same source items.
- **FR-018**: Automated tests MUST verify: configured interval of 10 minutes; first run on backend startup when enabled; single scheduler initialization; persistent status per run; source errors in summary/logs; overlap prevention; status endpoint consistency with scheduler/store; no duplicate events after restart.

### Key Entities

- **News Agent Run**: One execution of the news synchronization pipeline. Identified by `runId`; triggered as STARTUP, SCHEDULED, or MANUAL; progresses from RUNNING to a terminal status; aggregates processing totals and an optional error summary.
- **Source Result**: Outcome of processing one configured news source within a run (status, timing, item counts, non-sensitive error message).
- **Scheduler State**: Operational view of whether the agent is enabled, whether a run is active, the configured interval, and the next planned run time when known.
- **Distributed Lock**: Existing mutual-exclusion mechanism ensuring at most one active news-agent run across processes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With the agent enabled and interval set to 10, the first synchronization begins within 30 seconds of storage readiness on a normal cold start (no artificial full-interval delay).
- **SC-002**: After a completed run, the next scheduled attempt is aligned to the configured 10-minute interval (±30 seconds clock skew tolerance under normal load).
- **SC-003**: 100% of started runs leave a durable status record that reaches a terminal status (SUCCESS, PARTIAL_SUCCESS, FAILED, or SKIPPED) under normal and forced-failure test conditions.
- **SC-004**: When two triggers overlap (interval tick during an active run, or manual + scheduled), overlapping concurrent executions occur 0 times; the second attempt is skipped (not deferred) and leaves both a structured log and a durable SKIPPED run record visible via status/history.
- **SC-005**: After an intentional single-source failure in a multi-source run, operators can identify the failed source from the run record and structured logs within one completed run cycle; overall run status is PARTIAL_SUCCESS (or FAILED if all sources fail), never SUCCESS.
- **SC-006**: Authenticated admin status responses match the latest persisted run and live running flag in test scenarios 100% of the time for the fields under test (enabled, running, interval, last status/summary).
- **SC-007**: Re-running synchronization after backend restart does not increase duplicate event/article counts for identical already-ingested source items (duplicate skips increase instead).
- **SC-008**: Application health endpoints / public pages remain available when the agent is disabled, misconfigured, or when a synchronization fails in test simulations.

## Assumptions

- This feature updates the existing C2A News Agent from `003-kannada-news-agent` (and any subsequent agent ops work); ingestion/filtering/entity-linking behavior is unchanged except where needed to support scheduling, run records, logging, and status reporting.
- Default production/dev target configuration for this change is `NEWS_AGENT_ENABLED=true`, `NEWS_AGENT_RUN_ON_START=true`, `NEWS_AGENT_INTERVAL_MINUTES=10`. Missing/invalid interval disables the agent only; it does not crash the process or invent a fallback interval.
- When locked, missed ticks are skipped with both a structured log and a durable SKIPPED run record; the system does not queue deferred catch-up runs for missed intervals.
- Recent run history defaults to the **25** most recent runs when no page size is specified.
- Existing project authentication/authorization for admin/ops endpoints is reused; no new public unauthenticated ops surface. A new manual-run API/UI is not part of this feature’s delivery scope.
- Long-term retention/purge policy for run records beyond the default status window is unchanged unless an existing project convention already defines it; this feature does not introduce a new purge job.
- Postgres and connection/retry strategy are reused rather than inventing a parallel locking system.
- Structured log event names may follow the illustrative `[NEWS_AGENT]` patterns in the request (RUN_STARTED, SOURCE_COMPLETED, SOURCE_FAILED, RUN_COMPLETED, skip/retry variants) without requiring those exact strings if an existing logger convention is stronger—content requirements still apply.
- Verification includes running the available automated tests and build checks for the packages touched by this feature; deployment steps are limited to setting/confirming the three environment variables and restarting the backend.
