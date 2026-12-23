# Entity Resolution Prompt

Resolve ambiguous names to existing Chitrapata entities.

## Output rules
- Return `resolvedId: null` when confidence is insufficient.
- Include candidate IDs for admin disambiguation.
- Prefer exact Kannada/English alias matches over fuzzy guesses.
