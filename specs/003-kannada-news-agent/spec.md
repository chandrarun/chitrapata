# Feature Specification: Kannada News Agent

**Feature Branch**: `003-kannada-news-agent`

**Created**: 2026-09-30

**Status**: Active

**Input**: User description: C2A starts → News Agent → collect sources → fetch latest → extract Kannada cinema news → identify movie/person → check duplicate → verify source → save/update DB → frontend displays latest news

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Persist live Kannada cinema headlines (Priority: P1)

As Chitrapata, when the News Agent runs, it collects public news sources, fetches the latest items, keeps only Kannada/Sandalwood cinema stories, links movies/people when confident, skips duplicates, verifies the publication, and saves articles so the site can show them.

**Why this priority**: Without persistence, the UI only proxies ephemeral RSS and cannot deep-link or attach filmography.

**Independent Test**: Run `pnpm --filter @chitrapata/intelligence ingest:news -- --limit=15` and confirm `NewsArticle` rows with `isDemo=false` appear; `/api/news` lists them.

**Acceptance Scenarios**:

1. **Given** Google News RSS is reachable, **When** the agent runs, **Then** Kannada cinema headlines are saved to PostgreSQL `NewsArticle`.
2. **Given** the same headline/URL was ingested before, **When** the agent runs again, **Then** it does not create a duplicate row (may refresh movie/person links).

---

### User Story 2 - Readers see curated latest news (Priority: P1)

As a visitor, I open Home or News and see latest Kannada cinema headlines from the agent store, with links to in-app article pages when available.

**Why this priority**: Matches the end of the requested pipeline.

**Independent Test**: After ingest, open `/news` and Home “Latest News”; items link to `/news/:slug` when curated.

**Acceptance Scenarios**:

1. **Given** persisted non-demo articles exist, **When** I open `/news`, **Then** I see those articles (not only external RSS).
2. **Given** no persisted articles yet, **When** I open `/news`, **Then** live RSS feed still shows so the page is not empty.

---

### User Story 3 - Entity linking (Priority: P2)

As the catalog, news items that name a known film or person get `movieId` / `NewsArticlePerson` links for detail pages.

**Independent Test**: Ingest a headline containing a catalogued title; article `movieId` is set when match confidence is high.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST collect a configured list of public news sources (Google News RSS at minimum).
- **FR-002**: System MUST fetch latest articles from those sources.
- **FR-003**: System MUST filter to Kannada / Sandalwood cinema relevance.
- **FR-004**: System MUST attempt movie and person identification against the catalog.
- **FR-005**: System MUST detect duplicates by `sourceUrl` and normalized headline.
- **FR-006**: System MUST verify/upsert the publication `Source` before save.
- **FR-007**: System MUST save/update `NewsArticle` in PostgreSQL (project store — not MongoDB).
- **FR-008**: Frontend MUST display latest news from the persisted store when available, with RSS fallback.

### Key Entities

- **NewsArticle**: Curated headline, summary, category, source URL, optional movie/person links
- **Source**: Publication metadata and verification flags

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A single agent run with network access creates or updates ≥1 non-demo article within 2 minutes
- **SC-002**: Re-running the same batch increases duplicate skips, not row count 1:1
- **SC-003**: Home and News show curated items within one refresh after ingest

## Assumptions

- Storage is PostgreSQL via Prisma (existing Chitrapata stack); “MongoDB” in the flow diagram maps to this store
- No login scraping of social networks; public RSS/CSE only
- Body full-text scrape of publisher pages is out of scope for v1 (headline + summary from RSS)
