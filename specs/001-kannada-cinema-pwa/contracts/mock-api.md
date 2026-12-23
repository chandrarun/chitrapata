# Contract: Mock Content API

Frontend services MUST expose these async functions. MVP implementations read local fixtures. Future backend SHOULD mirror these shapes as REST resources under `/api/v1`.

## Common

- All list endpoints support optional `query?: string` and pagination `{ page?: number; pageSize?: number }` returning `{ items: T[]; total: number }`.
- Detail by `slug` returns `T | null` (UI maps null → 404).
- Errors: reject with `{ code: string; message: string }` only for unexpected failures (not empty results).

## Movies

| Function | Returns |
|----------|---------|
| `getNowShowing()` | `Movie[]` |
| `getUpcoming()` | `Movie[]` |
| `getMovieBySlug(slug)` | `Movie \| null` |
| `getMovies(filters?)` | `{ items: Movie[]; total }` |
| `getFeaturedHero()` | `Movie \| NewsArticle` |
| `getProductionSpotlight()` | `Movie[]` (for lifecycle section) |

## People

| Function | Returns |
|----------|---------|
| `getPeople(profession?)` | `Person[]` |
| `getPersonBySlug(slug)` | `Person \| null` |
| `getPopularPeople()` | `Person[]` |

## News & Buzz

| Function | Returns |
|----------|---------|
| `getNews({ category?, query? })` | `{ items: NewsArticle[]; total }` |
| `getNewsBySlug(slug)` | `NewsArticle \| null` |
| `getBuzz()` | `BuzzItem[]` |
| `getLatestNews(limit?)` | `NewsArticle[]` |

## Gallery

| Function | Returns |
|----------|---------|
| `getGalleryImages(filters)` | `GalleryImage[]` |
| `getGalleryByMovieSlug(slug)` | `GalleryImage[]` |
| `getGalleryByPersonSlug(slug)` | `GalleryImage[]` |
| `getGalleryByEvent(eventType)` | `GalleryImage[]` |

Filters: `people?`, `movieSlug?`, `eventType?`, `photographyType?`, `profession?`

## Testimonials / Events / Videos / Search

| Function | Returns |
|----------|---------|
| `getTestimonials(movieId?)` | `Testimonial[]` |
| `getFeaturedTestimonial()` | `Testimonial \| null` |
| `getCalendarEvents(month?: string)` | `CinemaEvent[]` |
| `getVideosForMovie(movieId)` | `Video[]` |
| `searchAll(query)` | `SearchResults` |

```ts
interface SearchResults {
  movies: Movie[];
  people: Person[];
  news: NewsArticle[];
  gallery: GalleryImage[];
  testimonials: Testimonial[];
}
```

## Future REST mapping (non-implemented)

```
GET /api/v1/movies?status=released&theatre=1
GET /api/v1/movies/:slug
GET /api/v1/people?profession=actor
GET /api/v1/news?category=trailer&q=
GET /api/v1/gallery?photographyType=bts
GET /api/v1/search?q=
```
