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
  hasFilmmakingYoutubeApi,
  searchFilmmakingYoutube,
  fetchFilmmakingYoutubeVideos,
} from './youtube/filmmaking.ts';
export type {
  FilmmakingYoutubeHit,
  FilmmakingYoutubeSearchHit,
  FilmmakingYoutubeVideoMeta,
} from './youtube/filmmaking.ts';
