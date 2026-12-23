import { hasKannadaScript, normalizeText } from '../utils/normalize.js';

export type IndustryClassification = 'KANNADA_CINEMA' | 'OTHER_INDIAN' | 'INTERNATIONAL' | 'UNKNOWN';

export type KannadaClassificationResult = {
  industry: IndustryClassification;
  originalLanguage: string;
  confidence: number;
  reasons: string[];
  verified: boolean;
};

const OTHER_INDIAN_LANGS = new Set(['hi', 'ta', 'te', 'ml', 'bn', 'mr', 'pa', 'gu', 'or']);

/**
 * Kannada film validation — never classify as Kannada solely because a Kannada site listed it.
 */
export function classifyKannadaFilm(input: {
  originalLanguage?: string | null;
  titleEn?: string | null;
  titleKn?: string | null;
  productionCountries?: string[];
  spokenLanguages?: string[];
  industryHint?: string | null;
  discoveryText?: string | null;
}): KannadaClassificationResult {
  const reasons: string[] = [];
  const lang = (input.originalLanguage ?? '').toLowerCase().trim();
  const discovery = `${input.titleEn ?? ''} ${input.discoveryText ?? ''}`;

  if (lang === 'kn' || lang === 'kannada') {
    reasons.push('original_language=kn');
    return {
      industry: 'KANNADA_CINEMA',
      originalLanguage: 'kn',
      confidence: 0.92,
      reasons,
      verified: true,
    };
  }

  if (OTHER_INDIAN_LANGS.has(lang)) {
    reasons.push(`original_language=${lang}`);
    return {
      industry: 'OTHER_INDIAN',
      originalLanguage: lang,
      confidence: 0.9,
      reasons,
      verified: true,
    };
  }

  if (lang && lang !== 'kn') {
    reasons.push(`original_language=${lang}`);
    return {
      industry: 'INTERNATIONAL',
      originalLanguage: lang,
      confidence: 0.85,
      reasons,
      verified: true,
    };
  }

  // Soft signals only — not enough to confirm alone
  if (input.titleKn && hasKannadaScript(input.titleKn)) {
    reasons.push('kannada_script_title');
  }
  if (input.spokenLanguages?.some((l) => l.toLowerCase() === 'kn' || l.toLowerCase() === 'kannada')) {
    reasons.push('spoken_language_includes_kn');
  }
  if (input.productionCountries?.includes('IN')) {
    reasons.push('production_country_IN');
  }
  if (/kannada|sandalwood|ಕನ್ನಡ/i.test(discovery)) {
    reasons.push('kannada_mentioned_in_discovery');
  }
  if (input.industryHint === 'KANNADA_CINEMA') {
    reasons.push('industry_hint_kannada_discovery');
  }

  if (reasons.length >= 2) {
    return {
      industry: 'KANNADA_CINEMA',
      originalLanguage: 'kn',
      confidence: 0.65,
      reasons,
      verified: false,
    };
  }

  if (reasons.length === 1) {
    return {
      industry: 'UNKNOWN',
      originalLanguage: lang || 'unknown',
      confidence: 0.4,
      reasons,
      verified: false,
    };
  }

  return {
    industry: 'UNKNOWN',
    originalLanguage: lang || 'unknown',
    confidence: 0.2,
    reasons: ['insufficient_evidence'],
    verified: false,
  };
}

/** Map Kannada/English production phrases to controlled statuses. */
export function interpretProductionPhrase(text: string): string | null {
  const n = normalizeText(text);
  const kn = text;

  if (
    /shooting.*complet|shoot.*wrapp|wrapped|ಶೂಟಿಂಗ್.*ಪೂರ್ಣ|ಶೂಟಿಂಗ್.*ಮುಗಿದ/.test(kn) ||
    /shooting completed|wrapped up|shoot wrap/.test(n)
  ) {
    return 'SHOOTING_COMPLETED';
  }
  if (/shooting start|ಶೂಟಿಂಗ್.*ಪ್ರಾರಂಭ|cameras roll/.test(n + kn)) return 'SHOOTING';
  if (/pre.?production|ಪೂರ್ವ ನಿರ್ಮಾಣ/.test(n + kn)) return 'PRE_PRODUCTION';
  if (/post.?production|ಪೋಸ್ಟ್/.test(n + kn)) return 'POST_PRODUCTION';
  if (/theatrical release|ರಿಲೀಸ್ ಆಯಿತು|released in theatres/.test(n + kn)) return 'THEATRICAL';
  if (/ott release|streaming/.test(n)) return 'OTT';
  if (/announced|ಘೋಷಣೆ|ಘೋಷಿಸಲಾಗಿದೆ/.test(n + kn)) return 'ANNOUNCED';
  return null;
}
