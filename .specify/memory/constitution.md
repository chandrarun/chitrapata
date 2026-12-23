<!--
Sync Impact Report
- Version change: (none) → 1.0.0
- Modified principles: N/A (initial ratification)
- Added sections: Core Principles (I–V), Product & Design Constraints, Development Workflow, Governance
- Removed sections: none
- Follow-up TODOs: none
-->

# ಚಿತ್ರಪಟ (Chitrapata) Constitution

## Core Principles

### I. Kannada-First Product Identity
The product MUST present as a premium Kannada cinema destination, not a
generic news portal. User-facing primary labels MUST prefer Kannada script
where specified (navigation, section titles, status labels, CTAs). English
MAY appear as supporting text, SEO metadata, or internal code identifiers.
Brand mark MUST remain **ಚಿತ್ರಪಟ | Kannada Cinema**. Rationale: cultural
authenticity and differentiation are non-negotiable product assets.

### II. Data-Separated UI (CMS-Ready)
Movie, person, news, gallery, testimonial, event, video, and production
timeline data MUST live in typed models and mock service/API layers—never
hard-coded inside presentational components. UI MUST consume services that
can later swap to REST/GraphQL without rewriting screens. Rationale:
frontend MVP must evolve into a backend-backed CMS product without a rewrite.

### III. Differentiator Features First
Implementation priority MUST protect the five differentiators: (1) movie
production lifecycle tracking, (2) filmmaker testimonials, (3) professional
movie gallery archive, (4) actor/actress photography profiles, (5) cinema
calendar/lifecycle events. Generic news listing MUST NOT crowd out these
experiences. Rationale: the product is cinema discovery + industry magazine,
not another news feed.

### IV. Mobile-First Performance & PWA
Layouts MUST be designed mobile-first with intentional mobile navigation
(bottom nav or drawer). Routes MUST be code-split; images MUST lazy-load;
PWA manifest, service worker, offline fallback, and installability MUST ship
with the MVP. Target Lighthouse Performance, Accessibility, Best Practices,
and SEO scores of 90+. Rationale: most Kannada cinema audiences browse on
phones; installable offline-capable UX is a core requirement.

### V. Accessible Cinematic Craft Over Template UI
Visual design MUST use a dark cinematic palette (black/charcoal + warm gold
or amber accent + white type), large imagery, editorial typography, and
generous spacing. Cards MUST be used sparingly—only when they aid interaction.
UI MUST meet semantic HTML, keyboard navigation, focus states, alt text, and
contrast requirements. Rationale: premium film-magazine feel and inclusive
access are both mandatory quality bars.

## Product & Design Constraints

- Stack for MVP: React, TypeScript, Vite, Tailwind CSS, React Router,
  Lucide React, `vite-plugin-pwa`.
- Mock data MUST be fictional but believable Kannada cinema content; MUST NOT
  scrape copyrighted images—use safe placeholders or local assets.
- URL structure MUST use clean slugs (`/movies/:slug`, `/news/:slug`,
  `/filmmakers/:slug`, `/gallery/...`).
- Every content detail page MUST expose dynamic title, description, Open Graph,
  Twitter card, and canonical URL metadata.
- Home page section order is fixed unless constitutionally amended (Hero →
  Now Showing → News → Buzz → Upcoming → Production Status → Testimonials →
  Gallery → Popular People → Calendar → Newsletter → Footer).

## Development Workflow

1. Spec Kit flow: constitution → specify → plan → tasks → implement → converge.
2. Features MUST be broken into small reusable components under the documented
   component architecture; avoid monolithic page files.
3. TypeScript MUST compile clean; React warnings MUST be fixed before merge.
4. Before declaring a feature done: verify routes, responsive layouts,
   navigation, image loading, PWA manifest/service worker, and unbroken links.
5. Backend/NestJS/PostgreSQL work is OUT OF SCOPE until explicitly requested;
   keep service interfaces ready for future swap.

## Governance

This constitution supersedes ad-hoc implementation preferences. Amendments
require: (1) documented rationale in the Sync Impact Report comment,
(2) semantic version bump (MAJOR for principle removal/redefinition, MINOR for
new principles/material expansion, PATCH for clarifications), (3) update of
`LAST_AMENDED_DATE`. All implementation plans and PRs MUST verify compliance
with Core Principles I–V. Complexity beyond YAGNI MUST be justified in the
plan. Runtime guidance lives in feature specs under `specs/`.

**Version**: 1.0.0 | **Ratified**: 2026-09-27 | **Last Amended**: 2026-09-27
