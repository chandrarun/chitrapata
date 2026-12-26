import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();
export * from '@prisma/client';
export { PrismaClient };

export {
  hasYoutubeSearch,
  searchYoutubeFullMovie,
  scoreFullMovieHit,
  youtubeIdFromUrl,
  youtubeEmbedUrl,
  youtubeThumbUrl,
  youtubeWatchUrl,
} from './youtube/fullMovies.ts';
export type { YoutubeFullMovieHit } from './youtube/fullMovies.ts';

export {
  searchYoutubeTrailer,
  searchYoutubeTrailerDetailed,
  checkYoutubeVideoAvailable,
  youtubeTrailerSearchUsable,
} from './youtube/trailers.ts';
export type { YoutubeTrailerHit } from './youtube/trailers.ts';

export {
  getMovieVideos,
  pickYoutubeTrailer,
  discoverAllKannadaInWindow,
} from './tmdb/client.ts';
export type { TmdbMovieListItem } from './tmdb/client.ts';

export {
  fillMovieDetailsFromTmdb,
  replaceMovieCreditsFromTmdb,
  upsertTmdbCastPerson,
  upsertTmdbCrewPerson,
  mapTmdbJob,
} from './tmdb/credits.ts';

export {
  hasFilmmakingYoutubeApi,
  searchFilmmakingYoutube,
  fetchFilmmakingYoutubeVideos,
} from './youtube/filmmaking.ts';
export type {
  FilmmakingYoutubeHit,
  FilmmakingYoutubeSearchHit,
  FilmmakingYoutubeVideoMeta,
} from './youtube/filmmaking.ts';
