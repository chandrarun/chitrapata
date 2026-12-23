# Admin Agent Management

Administrators can enable or disable production AI agents from **Admin → Agents** (`/admin/agents`).

## Migration

```bash
pnpm --filter @chitrapata/database exec prisma migrate deploy
# or during development:
pnpm --filter @chitrapata/database migrate
```

Migration `20261012100000_agent_configuration` creates:

- `AgentConfiguration` — authoritative `enabled` flag per `agentId` (defaults **true**)
- `AgentConfigurationAudit` — enable/disable history with admin id
- `AgentExecutionEvent` — skipped/cancelled execution audit (`AGENT_DISABLED`, etc.)

Existing agents are seeded **enabled** so production behaviour is preserved. Env scheduler flags (`NEWS_AGENT_ENABLED`, `INTELLIGENCE_SCHEDULER_ENABLED`, …) still gate whether timers tick; the DB flag is an additional kill switch enforced at every execution entry point.

## API (admin auth required)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/admin/agents` | List agents + config/runtime status (`enabled`, `category`, `executionStatus`, `q`) |
| GET | `/api/admin/agents/:agentId` | Single agent status |
| GET | `/api/admin/agents/:agentId/executions` | Recent execution / skip history |
| POST | `/api/admin/agents/:agentId/enable` | Enable agent |
| POST | `/api/admin/agents/:agentId/disable` | Disable agent (cooperative stop for filmmaking / YouTube scraper when running) |

## Enforcement

`assertAgentExecutionAllowed` / `checkAgentExecutionAllowed` in `@chitrapata/intelligence` reads the latest DB row before starting work (**fail closed** on DB errors). Wired into:

- Monthly / daily cinema intelligence
- News agent (before and after lock acquire)
- Full movie agent
- Filmmaking agent
- Social health + discovery/reverify
- YouTube URL scraper start

There is **no Bull/Redis queue**; schedulers are in-process `setInterval` on the API. Disabling does not auto-replay missed scheduled runs when re-enabled.

## In-flight limitations

- **Filmmaking** and **YouTube scraper**: disable requests a cooperative stop; UI may show `stopping` / `running` until exit.
- **Monthly / daily / news / social**: a run already past the guard continues; new starts are blocked. News jobs that hold the lock but have not started agent logic are skipped on the post-lock re-check.
