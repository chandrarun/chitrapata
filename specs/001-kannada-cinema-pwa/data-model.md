# Data Model: ಚಿತ್ರಪಟ

## Enums

```ts
type MovieStatus =
  | "announced"
  | "pre-production"
  | "shooting"
  | "post-production"
  | "ready"
  | "released";

type TheatreLabel =
  | "now-showing"
  | "week-2"
  | "week-3"
  | "successful-run"
  | "housefull";

type UpcomingLabel =
  | "announced"
  | "shooting-started"
  | "shooting"
  | "post-production"
  | "ready-for-release";

type ProductionStage =
  | "announcement"
  | "pre-production"
  | "shooting-started"
  | "shooting-completed"
  | "post-production"
  | "first-look"
  | "teaser"
  | "trailer"
  | "censor"
  | "release";

type PersonProfession =
  | "actor"
  | "actress"
  | "director"
  | "writer"
  | "cinematographer"
  | "editor"
  | "music-director"
  | "producer"
  | "technician"
  | "art-director"
  | "stunt-choreographer"
  | "costume-designer"
  | "makeup-artist";

type NewsCategory =
  | "cinema"
  | "actors"
  | "actresses"
  | "directors"
  | "technicians"
  | "shooting"
  | "trailer"
  | "ott"
  | "box-office"
  | "events";

type EditorialLabel = "BREAKING" | "EXCLUSIVE" | "TRENDING" | "UPDATE";

type EventType =
  | "announcement"
  | "shooting-start"
  | "shooting-completion"
  | "first-look"
  | "teaser"
  | "trailer"
  | "audio-launch"
  | "release"
  | "premiere"
  | "awards"
  | "festival"
  | "press-meet";

type PhotographyType =
  | "on-set"
  | "bts"
  | "portrait"
  | "promotional"
  | "red-carpet";

type VideoType = "teaser" | "trailer" | "song" | "interview";
```

## Entities

### Movie
| Field | Type | Notes |
|-------|------|-------|
| id | string | UUID or slug-id |
| slug | string | URL key |
| title | string | English |
| kannadaTitle | string? | |
| poster | string | URL |
| backdrop | string? | |
| genre | string[] | |
| certification | string? | U/UA/A |
| runtimeMinutes | number? | |
| releaseDate | string? | ISO date |
| expectedRelease | string? | |
| rating | number? | 0–10 |
| status | MovieStatus | |
| theatreLabel | TheatreLabel? | if now showing |
| upcomingLabel | UpcomingLabel? | |
| productionStage | ProductionStage | current |
| timeline | ProductionTimelineItem[] | |
| synopsis | string | |
| kannadaSynopsis | string? | |
| cast | CastMember[] | |
| crew | CrewMember[] | |
| productionHouse | string? | |
| galleryImageIds | string[] | |
| videoIds | string[] | |
| newsIds | string[] | |
| testimonialIds | string[] | |
| featured | boolean | hero eligibility |

### Person
| Field | Type | Notes |
|-------|------|-------|
| id, slug, name, kannadaName | string | |
| profession | PersonProfession | |
| portrait | string | |
| bio | string? | |
| filmography | string[] | movie ids |
| upcomingMovieIds | string[] | |
| galleryImageIds | string[] | |
| newsIds | string[] | |
| interviewVideoIds | string[] | |
| featured | boolean | |

### CastMember / CrewMember
- personId, role/character or crewRole

### NewsArticle / BuzzItem
- id, slug, title (Kannada-capable), excerpt, body, image, category, labels[], author, publishedAt, readingMinutes, relatedMovieIds[], relatedPersonIds[]
- BuzzItem may omit long body

### GalleryImage
- id, src, alt, caption, movieId?, personIds[], eventType?, photographyType?, photographer?, width?, height?

### Testimonial
- id, personId, movieId?, quote, videoId?

### CinemaEvent
- id, title, date, eventType, movieId?

### Video
- id, title, type, thumbnail, url, movieId?, personId?

### ProductionTimelineItem
- stage: ProductionStage, completed: boolean, date?: string

## Relationships

- Movie 1—* Cast/Crew (via Person)
- Movie 1—* GalleryImage, Video, News, Testimonial, CinemaEvent
- Person 1—* GalleryImage, News, Testimonial, Video

## State transitions (Movie production)

`announcement → pre-production → shooting-started → shooting-completed → post-production → first-look → teaser → trailer → censor → release`

UI may mark all stages up to `productionStage` as completed.
