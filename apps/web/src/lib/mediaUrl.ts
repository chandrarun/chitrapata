/** Upgrade TMDB CDN paths to a sharper size for hero / large surfaces. */
export function mediaHiRes(
  url: string | null | undefined,
  size: 'w780' | 'w1280' | 'original' = 'original',
): string | null {
  if (!url) return null;
  if (!url.includes('image.tmdb.org/t/p/')) return url;
  return url.replace(/\/t\/p\/(?:w\d+|original)\//, `/t/p/${size}/`);
}

function primaryPosterUrl(movie: {
  posterUrl?: string | null;
  posters?: { url: string; isPrimary?: boolean; sortOrder?: number }[] | null;
}): string | null {
  const primary =
    [...(movie.posters ?? [])].sort((a, b) => {
      const pri = Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary));
      if (pri !== 0) return pri;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    })[0]?.url ?? movie.posterUrl;
  return primary ?? null;
}

/** Sharp portrait for the hero foreground. */
export function heroPosterUrl(movie: {
  posterUrl?: string | null;
  posters?: { url: string; isPrimary?: boolean; sortOrder?: number }[] | null;
}): string | null {
  return mediaHiRes(primaryPosterUrl(movie), 'original');
}

/** Blurred full-bleed layer — prefer the portrait so it matches the sharp poster. */
export function heroBlurUrl(movie: {
  backdropUrl?: string | null;
  posterUrl?: string | null;
  posters?: { url: string; isPrimary?: boolean; sortOrder?: number }[] | null;
}): string | null {
  const poster = mediaHiRes(primaryPosterUrl(movie), 'original');
  if (poster) return poster;
  if (movie.backdropUrl) return mediaHiRes(movie.backdropUrl, 'original');
  return null;
}

/** @deprecated Prefer heroBlurUrl for blurred backgrounds; kept for callers needing landscape. */
export function heroBannerUrl(movie: {
  backdropUrl?: string | null;
  posterUrl?: string | null;
  posters?: { url: string; isPrimary?: boolean; sortOrder?: number }[] | null;
}): string | null {
  return heroBlurUrl(movie);
}

export function posterThumbUrl(url: string | null | undefined): string | null {
  return mediaHiRes(url, 'w780') ?? url ?? null;
}
