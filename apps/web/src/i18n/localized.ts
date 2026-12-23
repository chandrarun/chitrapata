import type { Language } from './language.ts';
import { getLanguage } from './language.ts';

/** Bilingual field as returned by the API, or a plain single-language string. */
export interface LocalizedField {
  kn?: string | null;
  en?: string | null;
}

export type LocalizedText = string | LocalizedField | null | undefined;

function isLocalizedField(value: LocalizedText): value is LocalizedField {
  return typeof value === 'object' && value !== null;
}

/**
 * Resolves a bilingual value for the requested language, falling back to the
 * other language when the preferred one is missing so content never disappears.
 */
export function pickLocalized(text: LocalizedText, lang: Language = getLanguage()): string {
  if (text === null || text === undefined) {
    return '';
  }
  if (typeof text === 'string') {
    return text;
  }
  if (!isLocalizedField(text)) {
    return '';
  }

  const preferred = lang === 'kn' ? text.kn : text.en;
  const alternate = lang === 'kn' ? text.en : text.kn;
  return preferred?.trim() || alternate?.trim() || '';
}

/** Same resolution order for the legacy `{ title, kannadaTitle }` shape. */
export function pickPair(
  en: string | null | undefined,
  kn: string | null | undefined,
  lang: Language = getLanguage(),
): string {
  return pickLocalized({ en, kn }, lang);
}

export interface MovieTitleLike {
  title: string;
  kannadaTitle?: string;
}

export function movieTitle(movie: MovieTitleLike, lang: Language = getLanguage()): string {
  return pickPair(movie.title, movie.kannadaTitle, lang);
}

export function movieSubtitle(movie: MovieTitleLike, lang: Language = getLanguage()): string {
  const primary = movieTitle(movie, lang);
  const other = lang === 'kn' ? movie.title : (movie.kannadaTitle ?? '');
  return other && other !== primary ? other : '';
}

export interface PersonNameLike {
  name: string;
  kannadaName: string;
}

export function personName(person: PersonNameLike, lang: Language = getLanguage()): string {
  return pickPair(person.name, person.kannadaName, lang);
}

export function personSubtitle(person: PersonNameLike, lang: Language = getLanguage()): string {
  const primary = personName(person, lang);
  const other = lang === 'kn' ? person.name : person.kannadaName;
  return other && other !== primary ? other : '';
}
