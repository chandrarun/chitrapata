# Research: Kannada Cinema PWA

## R1. Frontend stack

- **Decision**: React 19 + TypeScript + Vite + Tailwind CSS + React Router + Lucide React + `vite-plugin-pwa`
- **Rationale**: Matches product requirements; strong PWA and DX for SPA MVP; easy code splitting via `React.lazy`
- **Alternatives considered**: Next.js (SSR SEO stronger but heavier and backend-adjacent); Remix; plain CRA (deprecated)

## R2. SEO in SPA

- **Decision**: `react-helmet-async` for per-route title/description/OG/Twitter/canonical; meaningful static `index.html` defaults for brand
- **Rationale**: Spec requires dynamic metadata; full SSR deferred until backend phase
- **Alternatives considered**: Next.js App Router metadata; prerender plugin (optional later)

## R3. PWA strategy

- **Decision**: `vite-plugin-pwa` with `generateSW`, precache app shell + critical assets, runtime cache for images (CacheFirst), navigateFallback to offline page, manifest theme `#111111`
- **Rationale**: Meets FR-015 with minimal custom SW code
- **Alternatives considered**: Manual Workbox config; Serwist

## R4. Images

- **Decision**: Use picsum.photos or placeholder.co / unsplash source URLs with deterministic seeds for mock posters; `loading="lazy"` + explicit width/height or aspect-ratio; optional blur placeholder CSS
- **Rationale**: Avoid copyright scraping; believable cinematic imagery
- **Alternatives considered**: Fully local generated SVGs only (less cinematic); paid stock

## R5. Gallery masonry + lightbox

- **Decision**: CSS columns or grid with varied `aspect-ratio` for masonry feel; custom lightbox with keyboard (Esc/arrows), focus trap, share via Web Share API fallback clipboard
- **Rationale**: Avoid heavy gallery libs; keep bundle small for Lighthouse
- **Alternatives considered**: `yet-another-react-lightbox`, `masonic`

## R6. Data layer pattern

- **Decision**: `src/types/*` + `src/data/*.ts` fixtures + `src/services/*` async functions returning `Promise<T>` (simulate latency 0–50ms) matching contracts in `contracts/mock-api.md`
- **Rationale**: Drop-in replacement with `fetch('/api/...')` later
- **Alternatives considered**: MSW (good for tests, extra setup); TanStack Query (useful later, optional for MVP)

## R7. Typography

- **Decision**: Google fonts via `@fontsource` or link: display serif for headlines (e.g. "Noto Serif Kannada" + "Instrument Serif" or "Playfair Display"), body "Noto Sans Kannada" + "DM Sans"
- **Rationale**: Kannada readability + cinematic editorial feel; avoid Inter/Roboto/Arial
- **Alternatives considered**: System fonts only (fails design rules)

## R8. Design tokens

- **Decision**: CSS variables — `--bg: #0a0a0a`, `--surface: #141414`, `--accent: #c9a227` (warm gold), `--text: #f5f5f5`, `--muted: #a3a3a3`
- **Rationale**: Constitution dark cinematic + gold accent; no purple/cream AI-default looks
- **Alternatives considered**: Full design-system package (overkill)

## R9. Testing scope for MVP

- **Decision**: Vitest smoke tests for services/slug helpers; manual quickstart checklist; Lighthouse CI optional later
- **Rationale**: Spec success criteria are mostly UX/PWA; full E2E deferred
- **Alternatives considered**: Playwright full suite (time-costly for first MVP ship)
