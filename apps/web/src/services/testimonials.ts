import { testimonials } from '../data/testimonials.ts';
import type { Testimonial } from '../types/index.ts';
import { delay } from './delay.ts';

export async function getTestimonials(movieId?: string): Promise<Testimonial[]> {
  await delay();
  if (!movieId) {
    return [...testimonials];
  }
  return testimonials.filter((testimonial) => testimonial.movieId === movieId);
}

export async function getFeaturedTestimonial(): Promise<Testimonial | null> {
  await delay();
  return testimonials[0] ?? null;
}
