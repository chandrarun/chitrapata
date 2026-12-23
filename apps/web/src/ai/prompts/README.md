# Chitrapata AI Prompt Templates

Specialized markdown templates consumed by cinema intelligence agents. In Phase 3 these are referenced as documentation and embedded prompt strings; a future `apps/agent` NestJS worker may load them from disk at runtime.

| File | Agent / Job |
|------|-------------|
| `movie_extraction.md` | MovieIntelligenceAgent / `movie-monitor` |
| `person_extraction.md` | PeopleIntelligenceAgent / `people-monitor` |
| `production_status.md` | ProductionTrackerAgent / `production-status-monitor` |
| `release_date.md` | ReleaseCalendarAgent / `release-calendar-monitor` |
| `news_classification.md` | NewsDiscoveryAgent / `news-discovery` |
| `interview_extraction.md` | TestimonialAgent / `interview-discovery` |
| `gallery_extraction.md` | GalleryDiscoveryAgent / `gallery-discovery` |
| `entity_resolution.md` | Core entity resolution helpers |
| `conflict_resolution.md` | Conflict merge recommendations |

Prompts must require evidence-backed outputs. Mock/demo runs label all proposals explicitly and must not assert real-world facts.
