# Confidence model

| Score | Action |
|------:|--------|
| 0.95–1.00 | Safe metadata may auto-approve |
| 0.80–0.94 | Create `AIUpdate` proposal |
| 0.60–0.79 | Editorial review required |
| &lt; 0.60 | Do not update authoritative data (`UNVERIFIED`) |

High-impact fields (`releaseDate`, `status`, cast/crew, certification, …) never auto-approve in Phase 1.

Conflicts: **never auto-approve**.

Scores are internal — not shown on the public site unless product decides later.
