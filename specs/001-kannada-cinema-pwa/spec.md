# Feature Specification: Kannada Cinema PWA (ಚಿತ್ರಪಟ)

**Feature Branch**: `001-kannada-cinema-pwa`

**Created**: 2026-09-27

**Status**: Draft

**Input**: User description: "Build a production-ready Kannada Cinema Progressive Web App (ಚಿತ್ರಪಟ) — premium film-industry digital magazine + cinema discovery platform for filmmakers, actors, technicians, and enthusiasts. Include now-showing/upcoming movies, production lifecycle tracking, industry buzz, news, filmmaker profiles, testimonials, photography gallery, actor galleries, cinema calendar, global search, PWA install/offline, Kannada-first branding, and CMS-ready data architecture."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Discover Cinema on Home (Priority: P1)

A cinema enthusiast opens ಚಿತ್ರಪಟ on their phone and immediately sees a cinematic hero story, then scrolls through currently running films, latest news, industry buzz, upcoming movies, production status, testimonials, gallery highlights, popular people, and a cinema calendar — ending with a follow/newsletter call and footer.

**Why this priority**: The homepage is the primary destination and must communicate that this is a premium Kannada cinema platform, not a generic news site.

**Independent Test**: Load `/` and verify all ordered sections render with realistic content and working CTAs.

**Acceptance Scenarios**:

1. **Given** a first-time visitor on mobile, **When** they open the home page, **Then** they see brand **ಚಿತ್ರಪಟ | Kannada Cinema**, a full-bleed hero with Kannada headline, short description, release info, and CTAs (ಇನ್ನಷ್ಟು ಓದಿ / ಸಿನಿಮಾ ನೋಡಿ).
2. **Given** the home page, **When** they scroll in order, **Then** sections appear as: Hero → Now in Theatres → Latest News → Industry Buzz → Upcoming → Production Status → Testimonials → Gallery → Popular People → Calendar → Newsletter → Footer.
3. **Given** any home section item, **When** they tap it, **Then** they navigate to the correct detail or listing page without broken links.

---

### User Story 2 - Browse Movies & Production Status (Priority: P1)

A user wants to know what is in theatres, what is coming soon, and where a film is in its production lifecycle (announcement through release).

**Why this priority**: Movie discovery and production tracking are core differentiators.

**Independent Test**: Visit movies listings and a movie detail; verify theatre status labels, upcoming statuses, and the 10-stage production timeline.

**Acceptance Scenarios**:

1. **Given** `/movies/now-showing`, **When** the page loads, **Then** each film shows poster, title, genre, certification, release date, rating, theatre status (e.g. ಈಗ ಥಿಯೇಟರ್‌ನಲ್ಲಿ, 2ನೇ ವಾರ, ಹೌಸ್‌ಫುಲ್), and short description.
2. **Given** `/movies/upcoming`, **When** the page loads, **Then** each film shows poster, title, lead actors, director, production house, expected release, and status (ಘೋಷಣೆ through ಬಿಡುಗಡೆಗೆ ಸಿದ್ಧ).
3. **Given** a movie detail `/movies/:slug`, **When** the user opens it, **Then** they see header (backdrop, poster, titles, genre, release, runtime, certification), cast, crew, journey timeline, gallery, videos, related news, and testimonials.
4. **Given** the “ಸಿನಿಮಾ ಈಗ ಎಲ್ಲಿದೆ?” section or movie journey, **When** viewed, **Then** the lifecycle stages Announcement → … → Release are visible as a horizontal timeline/progress.

---

### User Story 3 - Read News & Industry Buzz (Priority: P1)

A user follows Kannada industry updates via categorized news and a fast-moving buzz feed with editorial labels.

**Why this priority**: Editorial content drives daily return visits.

**Independent Test**: Open `/news` and `/buzz`; filter/search news; open an article.

**Acceptance Scenarios**:

1. **Given** `/news`, **When** the user filters by category (ಸಿನಿಮಾ, ನಟರು, ನಟಿಯರು, ನಿರ್ದೇಶಕರು, ತಂತ್ರಜ್ಞರು, ಶೂಟಿಂಗ್, ಟ್ರೈಲರ್, OTT, ಬಾಕ್ಸ್ ಆಫೀಸ್, ಈವೆಂಟ್ಸ್) or searches, **Then** the list updates to matching articles.
2. **Given** `/buzz`, **When** the page loads, **Then** each item shows image, category, headline, date/time, author, reading time, and optional label (BREAKING, EXCLUSIVE, TRENDING, UPDATE).
3. **Given** `/news/:slug`, **When** opened, **Then** the article displays full content with correct page title and share-oriented metadata.

---

### User Story 4 - Explore Gallery & People (Priority: P2)

A photography-minded fan browses a premium movie gallery (not a news image dump), filters by people/movies/events/photography type, opens lightboxes, and visits actor/actress profiles with filmography and masonry galleries.

**Why this priority**: Professional gallery and people photography are key differentiators after core discovery.

**Independent Test**: Use `/gallery` filters, open lightbox, visit `/filmmakers/:slug` and gallery person routes.

**Acceptance Scenarios**:

1. **Given** `/gallery`, **When** the user applies People, Movies, Events, or Photography filters, **Then** the masonry/grid updates accordingly and feels like a photography archive.
2. **Given** a gallery image, **When** tapped, **Then** a full-screen lightbox opens with caption, movie name, photographer credit, next/prev, share, and favorite/bookmark UI.
3. **Given** an actor/actress profile, **When** opened, **Then** large portrait, Kannada/English names, profession, filmography, gallery, latest news, upcoming movies, and interviews are available.
4. **Given** `/filmmakers`, **When** browsing categories (Actors through Technicians), **Then** each person card links to a profile with photo, name, profession, featured movies, updates, testimonials, and gallery.

---

### User Story 5 - Calendar, Search, Testimonials & PWA (Priority: P2)

A user checks industry dates on a calendar, searches across content types, reads filmmaker testimonials (“ಅವರು ಹೇಳುತ್ತಾರೆ”), and installs the app for offline/home-screen use.

**Why this priority**: Completes the MVP as a destination product and installable PWA.

**Independent Test**: Use `/calendar`, search overlay, `/testimonials`, and install/offline flows.

**Acceptance Scenarios**:

1. **Given** `/calendar`, **When** filtering by month, **Then** events for announcement, shooting, first look, teaser, trailer, audio launch, and release appear.
2. **Given** global search, **When** the user queries a movie/person/news term, **Then** categorized results appear in an elegant overlay and link correctly.
3. **Given** testimonials section/page, **When** viewed, **Then** editorial layouts show portrait, name, profession, movie, quote, and optional video interview.
4. **Given** a supported mobile browser, **When** the user meets install criteria, **Then** they can install ಚಿತ್ರಪಟ; offline, cached shell/pages show a graceful fallback instead of a blank failure.

---

### Edge Cases

- Empty search results show a clear empty state (not a blank screen).
- Missing poster/backdrop uses a branded placeholder, not a broken image icon.
- Unknown or invalid slugs show a friendly not-found page with navigation back home.
- Offline mode still presents app chrome and cached primary routes; uncached deep links show offline fallback.
- Long Kannada headlines wrap without clipping or overflow on narrow screens.
- Gallery with a single image still opens lightbox without broken next/prev behavior.
- Favorited/bookmarked gallery items persist for the session (local preference); no account required in MVP.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST brand the product as **ಚಿತ್ರಪಟ | Kannada Cinema** with tagline ಕನ್ನಡ ಸಿನಿಮಾದ ಕಥೆ, ಸುದ್ದಿ ಮತ್ತು ಸದ್ದು.
- **FR-002**: System MUST provide responsive navigation: desktop Kannada primary links (ಮುಖಪುಟ, ಸಿನಿಮಾಗಳು, ಥಿಯೇಟರ್‌ನಲ್ಲಿ, ಬರಲಿರುವ ಸಿನಿಮಾಗಳು, ಸಿನಿಮಾ ಸುದ್ದಿ, ಇಂಡಸ್ಟ್ರಿ ಬಜ್, ಫಿಲ್ಮ್‌ಮೇಕರ್ಸ್, ಮೂವಿ ಗ್ಯಾಲರಿ) and mobile Home / Movies / News / Gallery / More.
- **FR-003**: System MUST render the home page in the constitution-defined section order with cinematic hero and subtle motion.
- **FR-004**: System MUST list currently running theatre movies with status labels and support horizontal scroll on mobile and grid on desktop.
- **FR-005**: System MUST list upcoming movies with production-oriented status labels.
- **FR-006**: System MUST present a 10-stage movie production lifecycle timeline (Announcement through Release).
- **FR-007**: System MUST provide movie detail pages covering header, cast, crew, journey, gallery, videos, related news, and testimonials.
- **FR-008**: System MUST provide news listing with category filters and search, plus article detail pages.
- **FR-009**: System MUST provide an Industry Buzz feed with editorial labels (BREAKING, EXCLUSIVE, TRENDING, UPDATE).
- **FR-010**: System MUST provide a premium photography gallery with filters (People, Movies, Events, Photography types), masonry/grid, lazy loading, and lightbox (caption, movie, photographer, share, favorite).
- **FR-011**: System MUST provide filmmaker directory and person profiles (actors, actresses, and other professions) with filmography, gallery, news, upcoming, and interviews.
- **FR-012**: System MUST provide filmmaker testimonials section/page with editorial (non-generic-card) layout.
- **FR-013**: System MUST provide a cinema calendar/timeline filterable by month.
- **FR-014**: System MUST provide global search across movies, people, news, gallery, and testimonials with categorized results.
- **FR-015**: System MUST work as an installable PWA (manifest, icons, service worker, offline fallback, install prompt, splash/loading).
- **FR-016**: System MUST expose clean URLs for all primary content types as specified in product vision.
- **FR-017**: System MUST provide SEO metadata per content page (title, description, Open Graph, Twitter card, canonical).
- **FR-018**: System MUST keep all content in reusable data models and mock service functions — no hard-coded content inside UI components.
- **FR-019**: System MUST include footer with About/Contact/Advertise/Privacy/Terms/Editorial Policy links, social links, and copyright © ಚಿತ್ರಪಟ — Kannada Cinema.
- **FR-020**: System MUST meet accessibility basics: semantic headings, alt text, keyboard navigation, visible focus, ARIA where needed, sufficient contrast.
- **FR-021**: System MUST use fictional but believable Kannada cinema mock data and non-copyrighted placeholder imagery.
- **FR-022**: System MUST structure services so a future CMS/admin (CRUD for movies, people, news, gallery, testimonials, events, production status) can replace mock data without rewriting UI.
- **FR-023**: Users MUST be able to navigate all listed routes without dead ends; static informational pages (About, Contact, etc.) MAY be lightweight placeholders with correct branding.
- **FR-024**: System MUST intentionally design mobile layouts (not merely shrunk desktop), including bottom navigation or drawer.

### Key Entities

- **Movie**: Title (Kannada/English), poster/backdrop, genres, certification, runtime, release dates, theatre/upcoming status, production stage, cast, crew, ratings, description, related media.
- **Person**: Name (Kannada/English), profession, portrait, filmography, news, upcoming titles, interviews, gallery images, testimonials.
- **NewsArticle**: Headline, category, body, image, author, published time, reading time, labels, related movies/people.
- **BuzzItem**: Fast editorial update with category, label, headline, image, author, time.
- **GalleryImage**: Image, caption, movie association, person tags, event type, photography type, photographer credit.
- **Testimonial**: Person, profession, movie, quote, optional video.
- **CinemaEvent**: Date, type (announcement, shoot, first look, teaser, trailer, audio launch, release), related movie.
- **Video**: Type (teaser, trailer, song, interview), title, thumbnail, external or embed URL, related movie/person.
- **ProductionTimeline**: Ordered stages with completion state for a movie.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new visitor can identify a currently running Kannada film and open its detail page within 30 seconds from home.
- **SC-002**: A user can determine a featured film’s production stage (e.g. shooting vs trailer vs released) within 15 seconds of viewing the production tracker.
- **SC-003**: News filtering or search returns matching articles in under 2 seconds of perceived wait on a typical mobile connection (using local mock data, effectively instant).
- **SC-004**: Gallery lightbox open/next/previous works for 100% of sample images without layout collapse on mobile viewport widths ≥320px.
- **SC-005**: All primary navigation destinations listed in FR-002 and the URL structure are reachable and render complete (not stub/empty) content.
- **SC-006**: Automated quality audits on the production build achieve ≥90 in Performance, Accessibility, Best Practices, and SEO (or documented near-misses with fixes queued).
- **SC-007**: App installs as a standalone PWA on a supported mobile browser and shows offline fallback when network is unavailable.
- **SC-008**: At least 90% of sampled Kannada UI strings remain fully legible (no truncation of critical labels) on a 375px-wide viewport.
- **SC-009**: Zero hard-coded movie/news payloads inside presentational components in a spot-check of home, movie detail, news, and gallery.
- **SC-010**: Stakeholders recognize the product as a cinema magazine + discovery platform (not a generic news template) in a visual review of home + gallery + testimonials.

## Assumptions

- MVP is frontend-only with local mock JSON/services; no live CMS, auth, or payments.
- Newsletter/follow captures UI only (no real email backend); may store intent locally or show success toast.
- Favorite/bookmark is client-local (e.g. localStorage), not synced accounts.
- Video playback may deep-link or embed public placeholder URLs; no DRM streaming.
- Informational legal pages are concise placeholders sufficient for navigation completeness.
- Content language mix is Kannada-primary labels with English supporting copy where helpful for SEO and bilingual users.
- Image assets use royalty-free placeholders or generated local assets sized for demo performance.
- Future backend (Node/NestJS, PostgreSQL, object storage) is planned but explicitly out of MVP scope.
- “More” on mobile aggregates remaining nav destinations (Buzz, Filmmakers, Calendar, Testimonials, Search, About).
- Single locale for MVP (Kannada/English mixed UI); no full i18n framework required yet.
