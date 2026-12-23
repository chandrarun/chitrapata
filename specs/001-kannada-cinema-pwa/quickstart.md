# Quickstart: ಚಿತ್ರಪಟ MVP Validation

## Prerequisites

- Node.js 22+
- npm 10+

## Setup

```powershell
cd D:\Personal\kannada_film_website
npm install
npm run dev
```

Open the printed local URL (typically `http://localhost:5173`).

## Production / PWA check

```powershell
npm run build
npm run preview
```

In Chromium DevTools → Application: verify Manifest name `ಚಿತ್ರಪಟ - Kannada Cinema`, theme `#111111`, service worker active. Use Application → Service Workers → Offline to confirm offline fallback.

## Route smoke checklist

Visit and confirm non-empty content:

- `/`
- `/movies`, `/movies/now-showing`, `/movies/upcoming`, `/movies/:slug`
- `/news`, `/news/:slug`, `/buzz`
- `/filmmakers`, `/filmmakers/actors`, `/filmmakers/actresses`, `/filmmakers/:slug`
- `/gallery`, `/gallery/movies/:slug`, `/gallery/actors/:slug`
- `/testimonials`, `/calendar`, `/search`
- `/about`, `/contact` (placeholders OK)

## UX checks

1. Mobile width 375px: bottom nav works; home hero full-bleed; theatre row scrolls horizontally.
2. Production timeline horizontal stages visible on home and movie detail.
3. Gallery masonry + lightbox (Esc, arrows, caption, share/favorite).
4. Search overlay returns categorized results.
5. Kannada labels readable; focus rings visible on keyboard Tab.

## Expected outcomes

- No console errors on primary routes
- `npm run build` succeeds with zero TypeScript errors
- PWA installable from preview on supported browser
