export type MovieStatus =
  | 'announced'
  | 'pre-production'
  | 'shooting'
  | 'post-production'
  | 'ready'
  | 'released';

export type TheatreLabel =
  | 'now-showing'
  | 'week-2'
  | 'week-3'
  | 'successful-run'
  | 'housefull';

export type UpcomingLabel =
  | 'announced'
  | 'shooting-started'
  | 'shooting'
  | 'post-production'
  | 'ready-for-release';

export type ProductionStage =
  | 'announcement'
  | 'pre-production'
  | 'shooting-started'
  | 'shooting-completed'
  | 'post-production'
  | 'first-look'
  | 'teaser'
  | 'trailer'
  | 'censor'
  | 'release';

export type PersonProfession =
  | 'actor'
  | 'actress'
  | 'director'
  | 'writer'
  | 'cinematographer'
  | 'editor'
  | 'music-director'
  | 'producer'
  | 'technician'
  | 'art-director'
  | 'stunt-choreographer'
  | 'costume-designer'
  | 'makeup-artist';

export type NewsCategory =
  | 'cinema'
  | 'actors'
  | 'actresses'
  | 'directors'
  | 'technicians'
  | 'shooting'
  | 'trailer'
  | 'ott'
  | 'box-office'
  | 'events';

export type EditorialLabel = 'BREAKING' | 'EXCLUSIVE' | 'TRENDING' | 'UPDATE';

export type EventType =
  | 'announcement'
  | 'shooting-start'
  | 'shooting-completion'
  | 'first-look'
  | 'teaser'
  | 'trailer'
  | 'audio-launch'
  | 'release'
  | 'premiere'
  | 'awards'
  | 'festival'
  | 'press-meet';

export type PhotographyType =
  | 'on-set'
  | 'bts'
  | 'portrait'
  | 'promotional'
  | 'red-carpet';

export type VideoType = 'teaser' | 'trailer' | 'song' | 'interview';

export interface ProductionTimelineItem {
  stage: ProductionStage;
  completed: boolean;
  date?: string;
}

export interface CastMember {
  personId: string;
  character: string;
  role?: string;
}

export interface CrewMember {
  personId: string;
  crewRole: string;
}

export interface Movie {
  id: string;
  slug: string;
  title: string;
  kannadaTitle?: string;
  poster: string;
  backdrop?: string;
  genre: string[];
  certification?: string;
  runtimeMinutes?: number;
  releaseDate?: string;
  expectedRelease?: string;
  rating?: number;
  status: MovieStatus;
  theatreLabel?: TheatreLabel;
  upcomingLabel?: UpcomingLabel;
  productionStage: ProductionStage;
  timeline: ProductionTimelineItem[];
  synopsis: string;
  kannadaSynopsis?: string;
  cast: CastMember[];
  crew: CrewMember[];
  productionHouse?: string;
  galleryImageIds: string[];
  videoIds: string[];
  newsIds: string[];
  testimonialIds: string[];
  featured: boolean;
}

export interface Person {
  id: string;
  slug: string;
  name: string;
  kannadaName: string;
  profession: PersonProfession;
  portrait: string;
  bio?: string;
  filmography: string[];
  upcomingMovieIds: string[];
  galleryImageIds: string[];
  newsIds: string[];
  interviewVideoIds: string[];
  featured: boolean;
}

export interface NewsArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  image: string;
  category: NewsCategory;
  labels: EditorialLabel[];
  author: string;
  publishedAt: string;
  readingMinutes: number;
  relatedMovieIds: string[];
  relatedPersonIds: string[];
}

export interface BuzzItem {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body?: string;
  image: string;
  category: NewsCategory;
  labels: EditorialLabel[];
  author: string;
  publishedAt: string;
  readingMinutes: number;
  relatedMovieIds: string[];
  relatedPersonIds: string[];
}

export interface GalleryImage {
  id: string;
  src: string;
  alt: string;
  caption: string;
  movieId?: string;
  personIds: string[];
  eventType?: EventType;
  photographyType?: PhotographyType;
  photographer?: string;
  width?: number;
  height?: number;
}

export interface Testimonial {
  id: string;
  personId: string;
  movieId?: string;
  quote: string;
  videoId?: string;
}

export interface CinemaEvent {
  id: string;
  title: string;
  date: string;
  eventType: EventType;
  movieId?: string;
}

export interface Video {
  id: string;
  title: string;
  type: VideoType;
  thumbnail: string;
  url: string;
  movieId?: string;
  personId?: string;
}

export interface SearchResults {
  movies: Movie[];
  people: Person[];
  news: NewsArticle[];
  gallery: GalleryImage[];
  testimonials: Testimonial[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
}
