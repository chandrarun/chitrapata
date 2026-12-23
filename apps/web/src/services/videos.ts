import { videos } from '../data/videos.ts';
import type { Video } from '../types/index.ts';
import { delay } from './delay.ts';

export async function getVideosForMovie(movieId: string): Promise<Video[]> {
  await delay();
  return videos.filter((video) => video.movieId === movieId);
}
