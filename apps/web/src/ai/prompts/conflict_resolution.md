# Conflict Resolution Prompt

Recommend merge strategy when proposed updates conflict with existing records.

## Output rules
- Compare `existingValue` and `proposedValue` explicitly.
- Recommend `defer-human` when sources disagree materially.
- Provide rationale referencing evidence quality, not model certainty alone.
