export type LocalizedText = {
  kn?: string;
  en?: string;
};

export type AppLanguage = 'kn' | 'en';

export function pickLocalized(
  text: LocalizedText | string | null | undefined,
  lang: AppLanguage,
  fallback = '',
): string {
  if (!text) return fallback;
  if (typeof text === 'string') return text;
  return text[lang] || text.en || text.kn || fallback;
}

export function movieTitle(
  movie: { titleEn?: string; titleKn?: string | null; title?: string; kannadaTitle?: string },
  lang: AppLanguage,
) {
  if (lang === 'kn') return movie.titleKn || movie.kannadaTitle || movie.titleEn || movie.title || '';
  return movie.titleEn || movie.title || movie.titleKn || movie.kannadaTitle || '';
}

/** True when text is a real synopsis, not an admin placeholder or empty stub. */
export function isMeaningfulSynopsis(text: string | null | undefined): text is string {
  if (!text) return false;
  const s = text.trim();
  if (s.length < 12) return false;
  if (/^nothing found\b/i.test(s)) return false;
  if (/^admin overview\b/i.test(s)) return false;
  if (/overview update for\b/i.test(s)) return false;
  if (/^\[demo\]/i.test(s)) return false;
  if (/^placeholder\b/i.test(s)) return false;
  if (/^n\/?a$/i.test(s)) return false;
  if (/^(tbd|to be (added|updated|announced))\b/i.test(s)) return false;
  return true;
}

export function movieSynopsis(
  movie: { synopsisEn?: string | null; synopsisKn?: string | null },
  lang: AppLanguage,
): string | null {
  const primary = lang === 'kn' ? movie.synopsisKn || movie.synopsisEn : movie.synopsisEn || movie.synopsisKn;
  if (isMeaningfulSynopsis(primary)) return primary.trim();
  const secondary = lang === 'kn' ? movie.synopsisEn : movie.synopsisKn;
  if (isMeaningfulSynopsis(secondary)) return secondary.trim();
  return null;
}
