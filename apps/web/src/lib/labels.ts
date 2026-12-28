import type {
  EditorialLabel,
  EventType,
  MovieStatus,
  NewsCategory,
  PersonProfession,
  PhotographyType,
  ProductionStage,
  TheatreLabel,
  UpcomingLabel,
  VideoType,
} from '../types/index.ts';

/** Application brand: Chitrapata (ಚಿತ್ರಪಟ). */
export const brand = {
  name: 'ಚಿತ್ರಪಟ',
  latin: 'Chitrapata',
  /** Alias of `latin` for older call sites. */
  short: 'Chitrapata',
  tagline: 'ಸಿನಿಮಾದಿಂದ ಪ್ರೇಕ್ಷಕರಿಗೆ',
  taglineLatin: 'Cinema to Audience',
} as const;

export const theatreLabelMap: Record<TheatreLabel, string> = {
  'now-showing': 'Now showing',
  'week-2': 'Week 2',
  'week-3': 'Week 3',
  'successful-run': 'Successful run',
  housefull: 'Housefull',
};

export const upcomingLabelMap: Record<UpcomingLabel, string> = {
  announced: 'Announced',
  'shooting-started': 'Shooting started',
  shooting: 'Shooting',
  'post-production': 'Post production',
  'ready-for-release': 'Ready for release',
};

export const productionStageMap: Record<ProductionStage, string> = {
  announcement: 'Announcement',
  'pre-production': 'Pre-production',
  'shooting-started': 'Shooting started',
  'shooting-completed': 'Shooting completed',
  'post-production': 'Post production',
  'first-look': 'First look',
  teaser: 'Teaser',
  trailer: 'Trailer',
  censor: 'Censor',
  release: 'Release',
};

export const newsCategoryMap: Record<NewsCategory, string> = {
  cinema: 'Cinema',
  actors: 'Actors',
  actresses: 'Actresses',
  directors: 'Directors',
  technicians: 'Technicians',
  shooting: 'Shooting',
  trailer: 'Trailer',
  ott: 'OTT',
  'box-office': 'Box office',
  events: 'Events',
};

export const professionMap: Record<PersonProfession, string> = {
  actor: 'Actor',
  actress: 'Actress',
  director: 'Director',
  writer: 'Writer',
  cinematographer: 'Cinematographer',
  editor: 'Editor',
  'music-director': 'Music director',
  producer: 'Producer',
  technician: 'Technician',
  'art-director': 'Art director',
  'stunt-choreographer': 'Stunt choreographer',
  'costume-designer': 'Costume designer',
  'makeup-artist': 'Makeup artist',
};

export const movieStatusMap: Record<MovieStatus, string> = {
  announced: 'Announced',
  'pre-production': 'Pre-production',
  shooting: 'Shooting',
  'post-production': 'Post production',
  ready: 'Upcoming',
  released: 'Released',
};

export const eventTypeMap: Record<EventType, string> = {
  announcement: 'Announcement',
  'shooting-start': 'Shooting start',
  'shooting-completion': 'Shooting completion',
  'first-look': 'First look',
  teaser: 'Teaser',
  trailer: 'Trailer',
  'audio-launch': 'Audio launch',
  release: 'Release',
  premiere: 'Premiere',
  awards: 'Awards',
  festival: 'Festival',
  'press-meet': 'Press meet',
};

export const photographyTypeMap: Record<PhotographyType, string> = {
  'on-set': 'On set',
  bts: 'Behind the scenes',
  portrait: 'Portrait',
  promotional: 'Promotional',
  'red-carpet': 'Red carpet',
};

export const videoTypeMap: Record<VideoType, string> = {
  teaser: 'Teaser',
  trailer: 'Trailer',
  song: 'Song',
  interview: 'Interview',
};

export const editorialLabelMap: Record<EditorialLabel, string> = {
  BREAKING: 'Breaking',
  EXCLUSIVE: 'Exclusive',
  TRENDING: 'Trending',
  UPDATE: 'Update',
};

export function getMovieStatusLabel(status: MovieStatus): string {
  return movieStatusMap[status];
}

const RELEASED_MOVIE_STATUSES = new Set(['RELEASED', 'THEATRICAL', 'OTT', 'COMPLETED']);

/** Public-facing label for a catalogue movie status as stored by the API. */
export function catalogueStatusLabel(status: string | null | undefined): 'Announced' | 'Upcoming' | 'Released' {
  const key = String(status ?? '').toUpperCase();
  if (key === 'ANNOUNCED') return 'Announced';
  return RELEASED_MOVIE_STATUSES.has(key) ? 'Released' : 'Upcoming';
}

export const adminMovieStatuses = [
  { value: 'ANNOUNCED', label: 'Announced' },
  { value: 'READY', label: 'Upcoming' },
  { value: 'RELEASED', label: 'Released' },
  { value: 'COMPLETED', label: 'Completed' },
] as const;

export function adminMovieStatusLabel(status: string): string {
  return adminMovieStatuses.find((s) => s.value === status)?.label ?? status.replaceAll('_', ' ');
}

export function getEventTypeLabel(eventType: EventType): string {
  return eventTypeMap[eventType];
}

export function getPhotographyTypeLabel(type: PhotographyType): string {
  return photographyTypeMap[type];
}

export function getVideoTypeLabel(type: VideoType): string {
  return videoTypeMap[type];
}

export function getEditorialLabel(label: EditorialLabel): string {
  return editorialLabelMap[label];
}

export function getTheatreLabel(label: TheatreLabel): string {
  return theatreLabelMap[label];
}

export function getUpcomingLabel(label: UpcomingLabel): string {
  return upcomingLabelMap[label];
}

export function getProductionStageLabel(stage: ProductionStage): string {
  return productionStageMap[stage];
}

export function getNewsCategoryLabel(category: NewsCategory): string {
  return newsCategoryMap[category];
}

export function getProfessionLabel(profession: PersonProfession): string {
  return professionMap[profession];
}
