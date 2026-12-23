import { galleryImages } from '../data/gallery.ts';
import { movies } from '../data/movies.ts';
import { people } from '../data/people.ts';
import type {
  EventType,
  GalleryImage,
  PersonProfession,
  PhotographyType,
} from '../types/index.ts';
import { delay } from './delay.ts';

export interface GalleryFilters {
  people?: string[];
  movieSlug?: string;
  eventType?: EventType;
  photographyType?: PhotographyType;
  profession?: PersonProfession;
}

function resolveMovieId(movieSlug?: string): string | undefined {
  if (!movieSlug) {
    return undefined;
  }
  return movies.find((movie) => movie.slug === movieSlug)?.id;
}

function resolvePersonIds(slugsOrIds?: string[]): string[] {
  if (!slugsOrIds?.length) {
    return [];
  }
  return slugsOrIds.map((value) => {
    const bySlug = people.find((person) => person.slug === value);
    return bySlug?.id ?? value;
  });
}

function filterGalleryImages(filters: GalleryFilters): GalleryImage[] {
  const movieId = resolveMovieId(filters.movieSlug);
  const personIds = resolvePersonIds(filters.people);

  let professionPersonIds: string[] = [];
  if (filters.profession) {
    professionPersonIds = people
      .filter((person) => person.profession === filters.profession)
      .map((person) => person.id);
  }

  return galleryImages.filter((image) => {
    if (movieId && image.movieId !== movieId) {
      return false;
    }
    if (filters.eventType && image.eventType !== filters.eventType) {
      return false;
    }
    if (filters.photographyType && image.photographyType !== filters.photographyType) {
      return false;
    }
    if (personIds.length > 0 && !personIds.some((id) => image.personIds.includes(id))) {
      return false;
    }
    if (
      professionPersonIds.length > 0 &&
      !professionPersonIds.some((id) => image.personIds.includes(id))
    ) {
      return false;
    }
    return true;
  });
}

export async function getGalleryImages(filters: GalleryFilters = {}): Promise<GalleryImage[]> {
  await delay();
  return filterGalleryImages(filters);
}

export async function getGalleryByMovieSlug(slug: string): Promise<GalleryImage[]> {
  await delay();
  return filterGalleryImages({ movieSlug: slug });
}

export async function getGalleryByPersonSlug(slug: string): Promise<GalleryImage[]> {
  await delay();
  const person = people.find((entry) => entry.slug === slug);
  if (!person) {
    return [];
  }
  return galleryImages.filter((image) => image.personIds.includes(person.id));
}

export async function getGalleryByEvent(eventType: EventType): Promise<GalleryImage[]> {
  await delay();
  return filterGalleryImages({ eventType });
}
