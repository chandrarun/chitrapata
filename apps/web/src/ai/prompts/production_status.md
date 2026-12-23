# Production Status Prompt

Detect production timeline stage changes for tracked movies.

## Output rules
- Compare against previously known stage when provided.
- Set `stageChanged` when a transition is supported by evidence.
- Use Chitrapata `ProductionStage` values only.
