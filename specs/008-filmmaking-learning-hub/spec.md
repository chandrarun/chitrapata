# Feature Specification: Filmmaking Learning Hub MVP

**Feature Branch**: `008-filmmaking-learning-hub`

**Created**: 2026-10-06

**Status**: Draft

**Input**: User description: "Implement the first production-ready Chitrapata Filmmaking Learning Hub MVP — curated tutorials/masterclasses for four departments only (Script Writing, Direction, Cinematography, Music Composition); English-first and Kannada-ready; discover→verify→classify→curate via trusted sources and admin review; public /filmmaking library with modal playback; admin Intelligence Agent; no mock production data; extensible for future departments and languages."

## Clarifications

### Session 2026-10-06

- Q: Should the Filmmaking library use learner difficulty levels (Beginner / Intermediate / Advanced / All Levels)? → A: No — do not add any difficulty or skill levels for MVP (no Beginner, Intermediate, Advanced, or equivalent)
- Q: When someone opens an approved filmmaking tutorial, should they only get an in-page modal on the department library, or also a shareable page URL for that video? → A: Modal on department pages plus a shareable `/filmmaking/video/:slug` (or equivalent) page
- Q: How should the Filmmaking Intelligence Agent find YouTube educational videos for MVP? → A: Official YouTube Data API only (search + video metadata; no browser scrape)
- Q: For MVP, must admins be able to manually add a filmmaking tutorial URL for review, or is agent discovery plus review of discovered items enough? → A: Manual admin submit required in MVP (URL → pending review → approve/reject)
- Q: If an admin starts a Filmmaking agent run while another run is already in progress, what should happen? → A: One run at a time — block/reject new start while a run is active
- Q: Should public Filmmaking content use Beginner / Intermediate / Advanced difficulty levels (as in the simplified UX brief), or keep the prior no-difficulty decision? → A: Do not bring difficulty back — no learner levels, because Chitrapata is not tracking user performance; keep no Beginner / Intermediate / Advanced anywhere in MVP

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse the Filmmaking hub and four departments (Priority: P1)

An aspiring filmmaker opens **Filmmaking** from the main Chitrapata navigation and lands on a **simple, inviting** hub—not a technical knowledge database. They see a clear hero (“Learn the craft of cinema”) and **exactly four** large department cards (Script Writing, Direction, Cinematography, Music Composition), each with a short craft-focused description, subtle visual/icon, and a count of available approved resources. The hub MUST NOT show deep topic taxonomies, dozens of filters, advanced jargon, or long tutorial lists. Choosing a card asks “what craft do I want to learn?” and opens that department.

**Why this priority**: Without a navigable public hub and department pages, the product is not a learning destination; overload on the landing page would undermine the curated film-school feel.

**Independent Test**: With at least one approved video per department (or empty libraries), open `/filmmaking`, confirm four departments only, no deep taxonomy/filters on the landing page, navigate each `/filmmaking/:slug`, and confirm no other filmmaking departments appear.

**Acceptance Scenarios**:

1. **Given** a visitor on any public Chitrapata page, **When** they use main navigation, **Then** they see a **Filmmaking** item that leads to the filmmaking hub.
2. **Given** the filmmaking hub loads, **When** departments are displayed, **Then** exactly four active departments appear (Script Writing, Direction, Cinematography, Music Composition) with API-driven names/descriptions, optional resource counts, and **no** public listing of internal topics or advanced concepts on that page.
3. **Given** a visitor selects a department card, **When** navigation completes, **Then** they reach that department’s page (by department slug) with a department header and curated tutorial library area.
4. **Given** future departments may exist later as inactive/config-only, **When** the public hub renders in MVP, **Then** only the four active MVP departments are shown.
5. **Given** the hub page, **When** a visitor scrolls, **Then** they MAY see a small Featured Learning strip (about 4–8 approved resources) and brief “why curated” copy—but never the full library or deep taxonomy.
---

### User Story 2 - Discover and watch curated tutorials in a modal (Priority: P1)

On a department page, the visitor sees a craft header, search, and a **curated** video library with simple ordering (e.g. Recommended / Latest)—not a dump of every internal topic. Cards show thumbnail, title, creator/channel, and department—**without** difficulty/skill levels, quality scores, AI confidence, or internal admin metadata. Clicking opens an accessible modal (lazy official player; ESC/close/outside; Watch original). Shareable `/filmmaking/video/:slug` remains available. Public UI MUST feel like a curated film school, not “YouTube search inside Chitrapata.”

**Why this priority**: Curated watch-in-context learning is the core visitor value; a pile of outbound links alone fails the product vision.

**Independent Test**: Approve one real educational video; open its department page; open modal; confirm player loads only after open; close via ESC/button/outside; confirm player stops and focus returns.

**Acceptance Scenarios**:

1. **Given** approved videos exist for a department, **When** the visitor opens that department page, **Then** only approved, available videos appear (paginated), never pending, rejected, archived, or unavailable items.
2. **Given** the visitor uses search or topic filters, **When** results refresh, **Then** the library matches those criteria.
3. **Given** the visitor clicks a video card, **When** the modal opens, **Then** the external player loads only then (cards do not embed players), and title, creator, department, description, and topics are shown—with no difficulty or skill-level field.
4. **Given** the modal is open, **When** the visitor presses ESC, clicks close, or clicks outside, **Then** the modal closes, playback stops, focus is restored, and page scroll is preserved.
5. **Given** the modal is open, **When** the visitor chooses Watch original, **Then** they can open the source on the provider’s site via a validated allowed provider URL.
6. **Given** a mobile viewport, **When** the visitor browses departments and opens a video, **Then** department switching is usable (compact department controls) and the modal uses nearly full screen.
7. **Given** an approved video has a public slug, **When** a visitor opens its shareable filmmaking video URL (e.g. `/filmmaking/video/:slug`), **Then** they see the same player experience (title, metadata, topics, Watch original) with appropriate SEO metadata, without requiring them to start from a department card click.

---

### User Story 3 - Admin runs discovery and reviews before publish (Priority: P1)

An authorized admin opens Admin → Filmmaking, sees Intelligence dashboard counts (discovered, educational, approved, pending review, rejected, duplicates, unavailable, trusted sources, and per-department approved breakdown), configures a discovery run (language English, the four departments, trusted sources priority, optional date window), and starts discovery / classification / availability / revalidation actions. Admins can also **manually paste an allowlisted video URL** to create a pending-review candidate. Newly discovered or manually submitted resources normally enter **pending review**. The admin reviews each candidate with thumbnail, scores, AI reason, evidence, and provenance, then **Approve**, **Reject**, **Edit**, **Archive**, or **Recheck**. Public visitors never see unapproved items. Public users cannot run the agent.

**Why this priority**: Quality curation and human gatekeeping distinguish Chitrapata from an unfiltered video dump.

**Independent Test**: As admin, run discovery scoped to one department; confirm candidates land in pending review with evidence; approve one and reject one; confirm only the approved item appears on the public department page; as non-admin, confirm agent controls are inaccessible.

**Acceptance Scenarios**:

1. **Given** an admin is signed in with Filmmaking admin rights, **When** they open Filmmaking admin, **Then** they can access Dashboard, Intelligence Agent, Video Library, Pending Review, Departments, Topics, Trusted Sources, and Agent Runs.
2. **Given** the admin starts a discovery run for English and the four MVP departments with trusted-source priority, **When** the run completes, **Then** an agent-run record shows query/discovered/educational/duplicate/review counts, and new items are typically pending review (not auto-public); YouTube candidates are obtained via the official YouTube Data API (search + metadata), not browser scraping.
3. **Given** a pending candidate, **When** the admin opens review, **Then** they see classification fields, quality/relevance scores, educational reason, evidence, and source provenance, and can approve, reject, edit, archive, or recheck.
4. **Given** a video is approved, **When** a visitor opens the matching department library, **Then** that video appears; rejected/pending/unavailable do not.
5. **Given** a non-admin visitor, **When** they attempt agent or review actions, **Then** those actions are denied.
6. **Given** an approved video later becomes unavailable on the provider, **When** availability checking runs, **Then** status becomes unavailable (not deleted), it is hidden from public results, and it remains visible in admin.
7. **Given** an admin pastes an allowlisted provider video URL (e.g. YouTube or Vimeo), **When** they submit it, **Then** the system creates a pending-review filmmaking video (fetching permitted metadata when available) without publishing it until approved; duplicates of an existing platform + external id are rejected or linked as duplicates.
8. **Given** a Filmmaking agent run is already in progress, **When** an admin tries to start another discovery/classification/availability/revalidation run, **Then** the new start is blocked or rejected with a clear “already running” outcome until the active run finishes or is stopped.

---

### User Story 4 - Homepage and search surface Filmmaking (Priority: P2)

The Chitrapata homepage includes a **Learn Filmmaking** section with a short pitch and Explore Filmmaking CTA, plus a small selection of approved tutorials across the four departments. Site search gains a **Filmmaking** category so queries like “cinematography” can return approved learning resources alongside movies, people, and news.

**Why this priority**: Discovery beyond the hub increases reach; homepage and search are secondary to the hub itself.

**Independent Test**: With several approved videos, load homepage and confirm the section and sample cards; search a known tutorial title/topic and confirm Filmmaking results appear without exposing unapproved items.

**Acceptance Scenarios**:

1. **Given** approved filmmaking videos exist, **When** a visitor opens the homepage, **Then** they see Learn Filmmaking copy, an Explore Filmmaking action, and a small selection of approved videos.
2. **Given** no approved filmmaking videos yet, **When** the homepage loads, **Then** the section still explains the hub and links to Filmmaking without showing fake/demo video cards.
3. **Given** a visitor searches a filmmaking topic or approved title, **When** results render, **Then** a Filmmaking category can list matching approved resources.

---

### User Story 5 - Configure departments, topics, and trusted sources (Priority: P2)

Admins manage the four seeded departments (codes/slugs/names/descriptions/order/active), department topic taxonomies (seeded lists for each of the four departments), and a trusted educational source registry (categories, authority/priority, language support, related departments, active flag). Topic and department labels for UI and discovery queries come from this configuration. Videos may belong to multiple departments and multiple topics. Source priority values are configurable—not baked into opaque business rules. MVP seeds only the four departments and English-oriented trusted sources; other filmmaking departments are not activated in production for this release.

**Why this priority**: Extensibility without rewrite depends on configuration-driven taxonomy and sources.

**Independent Test**: Confirm seed has exactly four active departments and the specified topic sets; change a topic display name via admin; confirm public/API surfaces reflect the change; confirm a fifth department is not active in public MVP.

**Acceptance Scenarios**:

1. **Given** a fresh seed, **When** departments are listed, **Then** exactly four active departments exist with stable codes/slugs for Script Writing, Direction, Cinematography, and Music Composition.
2. **Given** Script Writing / Direction / Cinematography / Music Composition topic seeds, **When** topics are listed per department, **Then** the initial topic names from the product brief are present and ordered, and UI does not hard-code those topic names.
3. **Given** trusted sources are seeded (industry academies, established educators, film-scoring education sources, etc.), **When** discovery prioritizes sources, **Then** higher-authority configured sources are preferred over general web, without auto-approving every item from those sources.
4. **Given** an admin deactivates a source or topic, **When** subsequent discovery/public browsing runs, **Then** inactive items are not used for new discovery priority or public topic filters as appropriate.

---

### Edge Cases

- No approved videos yet: department pages show an empty library state (not fake placeholders).
- Video belongs to multiple MVP departments: it can appear under each assigned active department.
- Duplicate of the same provider video: system prevents duplicate library entries for the same platform + external video id (and normalized URL variants).
- Entertainment/news/trailer-reaction content: marked non-educational / rejected unless substantial educational value is evidenced.
- Non-English primary content: MVP public library focuses on English / primarily English; other languages may be stored for later but are not the MVP publish focus.
- Unavailable after approval: hidden publicly, retained historically, visible in admin.
- Invalid or disallowed embed/provider URL: rejected; arbitrary iframe URLs never allowed.
- Agent run fails mid-batch: run status/errors recorded; partial pending candidates remain reviewable; idempotent retries do not create duplicate videos; YouTube API quota/errors are logged without inventing video records.
- Second agent start while one is active: blocked/rejected with clear already-running feedback; the in-progress run continues.
- Mobile narrow screens: department controls scroll/compact; modal nearly full-screen; cards remain usable.
- Search with zero filmmaking hits: Filmmaking category empty or omitted without breaking other categories.
- Invalid manual submit URL or non-allowlisted provider: rejected with a clear admin error; no pending row created.

## Requirements *(mandatory)*

### Functional Requirements

#### Public experience

- **FR-001**: System MUST add **Filmmaking** to main public navigation linking to the filmmaking hub.
- **FR-002**: System MUST provide a filmmaking landing experience with hero messaging equivalent to “Filmmaking / Learn the craft of cinema” plus curated supporting copy, followed by exactly four department entry cards—**without** deep topic taxonomies, advanced jargon, or long tutorial lists on that page.
- **FR-002a**: Each department card MUST show name, short description, optional icon/visual, and a count of available approved resources; cards MUST NOT list individual internal topics.
- **FR-003**: System MUST provide per-department learning pages addressable by department slug for the four MVP departments (dynamic slug routing preferred when compatible with the existing app).
- **FR-004**: Department pages MUST include department header, tutorial search, simple curated browsing (e.g. Recommended / Latest), and a paginated video library—without Beginner / Intermediate / Advanced (or any equivalent) difficulty filters, and without exposing the full internal topic taxonomy as a dense filter wall.
- **FR-005**: Public library cards MUST show thumbnail (permitted source URLs), title, creator/channel, and department—without difficulty labels, quality/AI scores, evidence, or other admin-only metadata, and without embedding players on the card grid.
- **FR-006**: Selecting a library item MUST open an accessible modal player (keyboard, focus trap/restore, ESC/close/outside-click, stop playback on close, preserve scroll) that loads the official provider player only when opened, shows metadata/topics/description, and offers Watch original.
- **FR-006a**: System MUST also provide a shareable public video URL (e.g. `/filmmaking/video/:slug`) for each approved video that presents the same player experience and metadata; homepage/search links MAY use this URL.
- **FR-007**: Public surfaces MUST return only **approved** and **available** educational videos—never pending, rejected, archived, unavailable, or mock/demo production entries.
- **FR-008**: Homepage MUST include a Learn Filmmaking section with Explore CTA and a small selection of approved videos when any exist (empty-safe when none).
- **FR-009**: Global search MUST include a Filmmaking category over approved learning resources.
- **FR-010**: Public filmmaking hub, department pages, and shareable per-video routes MUST have SEO metadata (title, description, Open Graph/Twitter/canonical as applicable).
- **FR-011**: Mobile experience MUST support compact department navigation and near-fullscreen modal playback.

#### Departments, topics, languages

- **FR-012**: System MUST persist filmmaking departments as configurable records (stable code, slug, English name, optional Kannada name/description, icon, display order, active flag) and seed exactly four active MVP departments: Script Writing, Direction, Cinematography, Music Composition.
- **FR-013**: Public and admin UIs MUST load department names/descriptions from the department service/API—not hard-coded department name lists in presentational components.
- **FR-014**: Architecture MUST allow adding future departments via configuration/data without a major redesign; MVP MUST NOT activate additional departments in production.
- **FR-015**: System MUST persist per-department topics as configurable records for **internal** classification, search, and admin—and MAY seed detailed topic lists—while the **public** experience MUST keep categorization minimal (curated browsing first; not every internal topic as a primary filter).
- **FR-015a**: Public vs internal taxonomy: internal topics may be fine-grained; public UI MUST NOT overwhelm visitors with deep taxonomies on `/filmmaking` or as the first screen of a department.
- **FR-016**: A video MUST be associable with multiple departments and multiple topics, with optional confidence on each association.
- **FR-017**: System MUST support a learning-content language vocabulary including at least English, Kannada, Hindi, Telugu, Tamil, Malayalam, and Other; MVP discovery and public emphasis MUST prioritize English / primarily English.
- **FR-018**: UI language and tutorial content language MUST be modeled as independent concerns so a Kannada UI can later present English tutorials without schema redesign.

#### Trusted sources & discovery quality

- **FR-019**: System MUST maintain a trusted educational source registry (name, website, source category/type, authority/priority, official flag, language support, related departments, API/embed capability flags, active flag, reliability, last checked).
- **FR-020**: System MUST seed initial trusted sources appropriate to the four departments (industry/software education, established filmmaking educators, and film-scoring/composition education authorities) without treating source membership as automatic content approval.
- **FR-021**: Source priority scores MUST be configurable data (initial relative ranking: official industry highest, then film school / official software training, established educational and filmmaking creators, open educational resources, general educational, general web, unknown)—not hard-coded constants inside opaque scoring logic.
- **FR-022**: Discovery MUST prioritize trusted sources and official educational channels before broader search, and MUST scope MVP discovery to the four supported departments only.
- **FR-022a**: Discovery MUST prefer quality over quantity; MVP target catalogues are on the order of roughly 20–40 high-quality approved resources per Script Writing / Direction / Cinematography and about 15–30 for Music Composition—not thousands of indiscriminate results.
- **FR-022b**: StudioBinder and similar trusted educators MAY be used as **reference** for what concepts are worth teaching and which channels are reputable; Chitrapata MUST NOT copy StudioBinder (or other) site design, articles, copyrighted text, or course content—only curate/link/embed original permitted resources.
- **FR-023**: Discovery MUST generate search queries from configured department topics (and the example query families in the product brief) rather than a single hard-coded query list in UI code.
- **FR-024**: Educational relevance classification MUST prefer structured learning (tutorials, masterclasses, workshops, lectures, breakdowns, scene analysis with teaching value) and reject entertainment-first content (reviews, celebrity interviews without teaching focus, news, trailer reactions, songs, clips) unless substantial educational value is evidenced.
- **FR-025**: Language determination MUST use multiple signals (title, description, metadata, captions/transcript when legitimately available, channel info, classifier) and store language confidence—not title-only guessing.
- **FR-026**: After deterministic filters, classification MAY use AI to propose educational flag, language, content type, departments, topics, relevance/quality scores, and reason—**without inventing** URLs, creators, licenses, dates, or other facts not present in evidence, and **without** assigning Beginner / Intermediate / Advanced (or equivalent) difficulty levels.
- **FR-027**: Quality scoring MUST combine configurable factors (source authority, creator expertise, educational depth, technical quality, curriculum relevance, learning outcomes, clarity) and MUST NOT treat view counts or subscriber counts as sole quality proof.
- **FR-028**: Duplicate detection MUST enforce uniqueness for platform + external video id and normalize URL variants (short links, tracking parameters) to reduce reuploads/duplicates.
- **FR-029**: Every retained resource MUST store provenance evidence (source/channel metadata, language, educational, department, topic, quality evidence types as applicable).
- **FR-030**: Availability checking MUST periodically revalidate approved videos; if gone, mark unavailable (retain history, hide publicly, show in admin)—do not hard-delete for disappearance alone.

#### Video library model (conceptual)

- **FR-031**: System MUST store filmmaking learning videos with title (and optional EN/KN variants), slug, description variants, platform, external id, watch URL, optional embed URL, thumbnail URL, channel fields, learning language, duration, published date, content type, quality/relevance scores, educational flag, review status, source linkage, discovery timestamps, and relations to departments, topics, and evidence—and MUST NOT store or expose a learner difficulty / skill-level field for MVP.
- **FR-032**: Supported platforms for playback MUST be an allowlist (at least YouTube and Vimeo, plus controlled Other only when validated); arbitrary iframe URLs MUST be rejected.
- **FR-033**: Video statuses MUST include at least discovered, pending review, approved, rejected, unavailable, and archived.
- **FR-034**: Content types MUST include tutorial, masterclass, workshop, lecture, course, breakdown, scene analysis, case study, interview, documentary, and other.
- **FR-035**: System MUST NOT introduce Beginner, Intermediate, Advanced, All Levels, or any equivalent difficulty / skill-level taxonomy for filmmaking videos in MVP (public UI, admin review, classification output, public filters, or public data access)—including because Chitrapata does **not** track learner performance in this product phase.
- **FR-035a**: Full LMS features (courses, certificates, quizzes, assignments, progress tracking, badges, complex learning paths) remain out of MVP; establish high-quality curated content first.
- **FR-036**: Production UI MUST NOT be populated with fake sample/demo tutorials; production entries come from real discovery or approved admin submission. Test fixtures MUST stay isolated from production.

#### Public data access

- **FR-037**: System MUST expose public read access for: list departments; get department by slug; list videos for a department; list/search videos; get video by slug—supporting pagination, search, language, topic, content type, and sort filters (no difficulty filter)—returning only approved available items publicly.

#### Admin & agent operations

- **FR-038**: Only authorized admins MAY run the agent, approve/reject/edit/archive/recheck resources, and manage sources, departments, topics, and resource metadata.
- **FR-039**: Admin Filmmaking area MUST include Dashboard, Intelligence Agent, Video Library, Pending Review, Departments, Topics, Trusted Sources, and Agent Runs.
- **FR-040**: Dashboard MUST show counts for discovered, educational, approved, pending review, rejected, duplicates, unavailable, trusted sources, and approved breakdown by the four departments.
- **FR-041**: Admin MUST be able to trigger discovery, classification, availability check, and library revalidation with configuration for language (English MVP), departments (all four), sources (trusted-first), and optional date range.
- **FR-041a**: Admin MUST be able to manually submit an allowlisted provider video URL into the filmmaking library as a pending-review candidate (with permitted metadata fetch when available), then approve/reject/edit like agent-discovered items; MVP MUST NOT rely on agent discovery alone for content entry.
- **FR-041b**: System MUST allow at most one Filmmaking agent run at a time; attempting to start another while one is active MUST be blocked or rejected with a clear already-running indication (no parallel Filmmaking agent runs in MVP).
- **FR-042**: System MUST record agent runs (start/complete, status, query/discovered/educational/duplicate/approved/rejected/review counts, errors).
- **FR-043**: Background discovery/classification/availability work MUST be reliable (idempotent, retryable, rate-limited, observable/logged), using the project’s existing job infrastructure when available.
- **FR-044**: Discovery/provider integrations MUST use permitted official APIs or allowed integrations—no unauthorized scraping of private content, no blind whole-internet scrape, no permanent unauthorized mirroring of copyrighted media/thumbnails.
- **FR-044a**: For YouTube discovery in MVP, the agent MUST use the official YouTube Data API (search and video metadata) only—MUST NOT use browser automation scraping to find filmmaking tutorials.

#### Future-ready (out of MVP build, in-architecture)

- **FR-045**: Data model and APIs MUST remain compatible with a future learning-path structure (path → course → module → lesson → tutorial → exercise → project) without requiring a full rewrite; MVP MUST NOT implement a full LMS or progress tracking unless existing auth makes a trivial optional hook obvious—and even then progress tracking is non-blocking for MVP acceptance.
- **FR-046**: Existing Chitrapata movie/news/people features MUST continue to work; filmmaking learning content is a separate curated library, not a replacement for full-movie watch links.

### Key Entities

- **Filmmaking Department**: Configurable craft area (code, slug, localized names/descriptions, order, active); MVP seeds four.
- **Filmmaking Topic**: Configurable subject within a department; many videos per topic; many topics per video.
- **Educational Source**: Trusted origin registry entry with type, authority/priority, languages, department relevance, active/reliability metadata.
- **Filmmaking Video**: Curated learning resource from an allowlisted platform, with classification, scores, status, and localization fields.
- **Video–Department / Video–Topic association**: Many-to-many links with optional confidence.
- **Video Evidence**: Provenance snippets tying classification decisions to retrieved signals.
- **Agent Run**: Audit of a discovery/classification/availability batch and its counters.
- **Source priority configuration**: Ordered authority weights used by discovery/quality—editable without code changes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new visitor can open Filmmaking from main nav and reach a department library in under 30 seconds on a typical mobile connection.
- **SC-002**: Public hub always shows exactly four active departments in MVP; adding a fifth department later requires configuration/data changes only—no public hard-coded four-name rewrite.
- **SC-003**: 100% of videos shown on public filmmaking pages are approved and available at time of request (spot-check: zero pending/rejected/unavailable leakage in a 50-item sample).
- **SC-004**: For an approved YouTube (or allowlisted) tutorial, 95% of first-time opens via department modal or shareable video URL successfully present the official player and metadata.
- **SC-005**: Modal keyboard path works: open → Tab within dialog → ESC closes → focus returns to the invoking control in manual accessibility checks on desktop and mobile web.
- **SC-006**: After an admin discovery run scoped to one department, at least one educational candidate (when sources yield results) appears in pending review with evidence and proposed department/topic labels within the run’s completion report.
- **SC-007**: Duplicate prevention: submitting/discovering the same platform video id twice results in a single library record (second attempt detected as duplicate).
- **SC-008**: When an approved video is marked unavailable, it disappears from public library/search within the next public refresh/cache window and remains inspectable in admin.
- **SC-009**: Non-admin users cannot start agent runs or change approval state (verified by unauthorized attempt → denied).
- **SC-009a**: While one Filmmaking agent run is active, a second start attempt is denied or blocked 100% of the time in admin smoke tests, with clear already-running feedback.
- **SC-010**: Homepage Learn Filmmaking and search Filmmaking category surface only approved items; with zero approved items, no fake demo cards appear.
- **SC-011**: Seeded topic coverage: each of the four departments has its full initial topic list available for filtering/classification (counts match the brief’s topic lists).
- **SC-012**: Existing Chitrapata movie watch, news, and people flows remain usable after Filmmaking ships (no regressions in smoke tests of those areas).

## Assumptions

- Filmmaking Learning Hub is a **separate** curated educational library from the existing catalogue **full-movie watch** feature; they may both use YouTube as a provider but do not share the same approval queue or public UI.
- MVP content language focus is **English / primarily English**; Kannada and other languages are schema-ready but not required in the public library for launch.
- Newly discovered items **normally require human approval** before public visibility; there is no silent auto-publish path for MVP.
- Admins may also **manually submit** a resource for review/approval as an alternative to agent discovery.
- Manual admin URL submit is a **required MVP capability**, not a post-launch nice-to-have.
- Only **one** Filmmaking agent run may be active at a time; parallel starts are rejected until completion or stop.
- “Trusted source” raises baseline trust and discovery priority but **never** equals automatic approval.
- Thumbnails use provider-permitted remote URLs/metadata; Chitrapata does not permanently mirror copyrighted thumbnails unless licensing explicitly allows.
- Discovery uses **permitted** official provider APIs/integrations and trusted-source workflows—not unauthorized private-content access or indiscriminate scraping.
- MVP YouTube discovery uses the **official YouTube Data API** (search + metadata) only; browser scrape for filmmaking discovery is out of scope.
- Background processing reuses existing queue/worker infrastructure when present; if temporarily unavailable, admin-triggered runs still must complete safely with logging.
- Full LMS learning paths, exercises, projects, and learner progress tracking are **out of MVP scope** but must not be architecturally blocked.
- Future departments (Editing, Sound Design, Acting, etc.) are documented as future configuration, not MVP production seeds.
- Premium cinematic UI should follow existing Chitrapata visual language (constitution: Kannada-first brand elsewhere on the site; Filmmaking hub copy may be English-first for MVP educational content while still living inside the Chitrapata shell).
- Homepage/search deep links to `/filmmaking/video/:slug` open the shareable player page (or equivalent) for approved available videos only.
- Performance expectations: paginated libraries, lazy imagery, no mass-loading of external players, server-side filtering where appropriate.
- MVP deliberately omits learner difficulty / skill levels (Beginner, Intermediate, Advanced, etc.) on public cards, filters, admin review, and classification—**reaffirmed**: no difficulty because user performance is not tracked.
- Public `/filmmaking` stays simple and inviting for first-time visitors; deep internal classification stays in admin/agent layers.
- Trusted sources such as StudioBinder inform curation strategy as references, not as content to republish.

## Out of Scope (MVP)

- Activating filmmaking departments beyond the four listed
- Full LMS (courses, modules, lessons progress, exercises, graded projects, certificates, quizzes, badges)
- Learner difficulty or skill-level taxonomy (Beginner / Intermediate / Advanced / All Levels or equivalents)
- Learner performance / progress tracking
- Exposing full internal topic taxonomies on the public landing page
- Copying third-party film-school site design or copyrighted lesson text
- Kannada (or other non-English) tutorial corpus as a launch requirement
- Downloading/hosting full video files or unauthorized thumbnail mirrors
- Blind whole-web scraping without trusted-source prioritization
- Browser automation scraping to discover filmmaking YouTube tutorials (MVP uses YouTube Data API only)
- Replacing or merging with the existing full-movie catalogue watch workflow
- Collecting thousands of low-quality videos for vanity catalogue size
