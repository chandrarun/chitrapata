export type ContentLanguage = 'kn' | 'en' | 'mixed';

const KANNADA_RANGE = /[\u0C80-\u0CFF]/;
const LATIN_RANGE = /[A-Za-z]/;

export function detectLanguage(text: string): ContentLanguage {
  const hasKannada = KANNADA_RANGE.test(text);
  const hasLatin = LATIN_RANGE.test(text);

  if (hasKannada && hasLatin) return 'mixed';
  if (hasKannada) return 'kn';
  if (hasLatin) return 'en';
  return 'mixed';
}

export function isMostlyKannada(text: string): boolean {
  const kannadaChars = (text.match(/[\u0C80-\u0CFF]/g) ?? []).length;
  const latinChars = (text.match(/[A-Za-z]/g) ?? []).length;
  return kannadaChars > latinChars;
}

export function normalizeMixedText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
