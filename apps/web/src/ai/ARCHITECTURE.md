# Chitrapata AI Cinema Intelligence — Phase 3 Architecture

> **Production ops agents live elsewhere.** The live News, Monthly, Daily, Full Movie, Filmmaking, and Social runners are in `@chitrapata/intelligence`, operated from **Admin → Agentic** (`/admin/agentic`, with a Run & review tab and an On / off settings tab). The `src/ai/jobs` registry below is a **legacy mock/demo stub** — all jobs are `enabled: false` and must not be treated as the production agent surface (see feature `012-intelligence-center-ops`).

Phase 3 introduces a self-contained TypeScript module under `src/ai/` for cinema intelligence workflows. It runs entirely in mock/demo mode today and is designed to migrate into a dedicated NestJS worker at `apps/agent` without rewriting domain logic.

## Boundaries

| Layer | Responsibility | Future home |
|-------|----------------|-------------|
| `providers/` | LLM vendor abstraction (`completeStructured`) | `apps/agent/src/providers` |
| `schemas/` | Zod contracts for every structured agent output | shared package or `apps/agent` |
| `agents/` | Single-purpose intelligence agents | `apps/agent/src/agents` |
| `core/` | Orchestration, confidence, entity helpers | `apps/agent/src/core` |
| `jobs/` | Named schedulable jobs + metadata | `apps/agent/src/jobs` + cron/queue |
| `prompts/` | Markdown prompt templates | loaded from disk in Nest worker |

The React app (`src/pages`, `App.tsx`) does **not** call LLM APIs directly. Admin UI may import `cinemaAgent` and `useAiReviewStore` for local review overlays on demo proposals.

## Data flow

```
Job registry → ChitrapataCinemaAgent.run(job)
             → Agent (prompt + schema)
             → AIProvider.completeStructured()
             → Zod-validated demo proposal + evidence
             → Optional aiReviewStore approve/reject overlay
```

## Confidence routing

Configurable in `core/confidence.ts`:

- **auto** — score ≥ 95
- **review** — 80–94
- **human** — 60–79
- **reject** — < 60

Mock proposals never bypass review UI; all outputs include `meta.isDemo: true`.

## Mock vs production

- Default provider: `MockAIProvider` (deterministic, labeled `[DEMO]` fields).
- `OpenAIProvider` is a stub that throws until wired in `apps/agent` with secrets management.
- No real-world facts are invented in mock fixtures; evidence excerpts state their demo nature.

## NestJS migration notes

1. Move `ChitrapataCinemaAgent` into a `@Injectable()` service with injected `AIProvider`.
2. Replace in-browser `cinemaAgent` singleton with HTTP/queue triggers from admin.
3. Persist review decisions from `aiReviewStore` to API/database instead of local Zustand.
4. Load `prompts/*.md` at startup; keep schema keys aligned with `.describe()` tags for provider routing.

## Public entrypoint

Import from `src/ai/index.ts`:

```ts
import { cinemaAgent } from '../ai/index.ts';

const run = await cinemaAgent.run('movie-monitor');
```

See `src/stores/aiReviewStore.ts` for admin approve/reject local state on mock runs.
