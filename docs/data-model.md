# Intelligence data model

Core tables:

| Model | Purpose |
|-------|---------|
| `Source` / `SourceAlias` / `SourceRateLimit` | Registry |
| `FilmCandidate` | Pre-Movie discovery queue |
| `Movie` (+ industry, verificationStatus, confidenceScore, imdbId, officialWebsite) | Authoritative films |
| `EntityAlias` | Title/person aliases |
| `IntelligenceMovieEvent` | Evidence-backed timeline events |
| `Evidence` | Fact provenance (snippet + hash, not full articles) |
| `ChangeRecord` | Detected deltas |
| `Conflict` | Multi-source disagreements |
| `AIUpdate` | Editorial proposals |
| `AgentRun` | Run audit + report |
| `FetchedResource` | ETag / content-hash cache |
| `IntelligenceConfig` | Weights, schedule |

Tests must use clearly labeled fixtures (`TEST_MOVIE_*`). Production DB must not contain fake film facts from tests.
