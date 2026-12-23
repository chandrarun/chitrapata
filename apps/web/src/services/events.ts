import { cinemaEvents } from '../data/events.ts';
import type { CinemaEvent } from '../types/index.ts';
import { delay } from './delay.ts';

export async function getCalendarEvents(month?: string): Promise<CinemaEvent[]> {
  await delay();

  if (!month) {
    return [...cinemaEvents].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
  }

  return cinemaEvents
    .filter((event) => event.date.startsWith(month))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}
