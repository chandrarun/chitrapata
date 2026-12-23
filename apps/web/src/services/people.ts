import { people } from '../data/people.ts';
import type { Person, PersonProfession } from '../types/index.ts';
import { delay } from './delay.ts';

export async function getPeople(profession?: PersonProfession): Promise<Person[]> {
  await delay();
  if (!profession) {
    return [...people];
  }
  return people.filter((person) => person.profession === profession);
}

export async function getPersonBySlug(slug: string): Promise<Person | null> {
  await delay();
  return people.find((person) => person.slug === slug) ?? null;
}

export async function getPopularPeople(): Promise<Person[]> {
  await delay();
  return people.filter((person) => person.featured);
}
