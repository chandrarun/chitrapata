import { Instagram, Facebook, Youtube, Twitter, Globe, ExternalLink } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useMemo } from 'react';

export type PublicSocialAccount = {
  platform: string;
  handle: string | null;
  profileUrl: string;
  verificationStatus: string;
  confidenceScore: number | null;
  displayName: string | null;
  officialBadge: boolean;
};

export type PersonProfileUrls = {
  wikipediaUrl?: string | null;
  instagramUrl?: string | null;
  twitterUrl?: string | null;
  imdbUrl?: string | null;
};

const ICONS: Record<string, LucideIcon> = {
  INSTAGRAM: Instagram,
  FACEBOOK: Facebook,
  YOUTUBE: Youtube,
  X: Twitter,
  THREADS: Instagram,
  WEBSITE: Globe,
  IMDB: ExternalLink,
};

const LABELS: Record<string, string> = {
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  YOUTUBE: 'YouTube',
  X: 'X',
  THREADS: 'Threads',
  WEBSITE: 'Website',
  IMDB: 'IMDb',
};

function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, '').toLowerCase();
}

function fromPersonUrls(urls: PersonProfileUrls | undefined): PublicSocialAccount[] {
  if (!urls) return [];
  const rows: { platform: string; profileUrl: string }[] = [];
  if (urls.wikipediaUrl) rows.push({ platform: 'WEBSITE', profileUrl: urls.wikipediaUrl });
  if (urls.instagramUrl) rows.push({ platform: 'INSTAGRAM', profileUrl: urls.instagramUrl });
  if (urls.twitterUrl) rows.push({ platform: 'X', profileUrl: urls.twitterUrl });
  if (urls.imdbUrl) rows.push({ platform: 'IMDB', profileUrl: urls.imdbUrl });
  return rows.map((r) => ({
    platform: r.platform,
    handle: null,
    profileUrl: r.profileUrl,
    verificationStatus: 'UNVERIFIED',
    confidenceScore: null,
    displayName: null,
    officialBadge: false,
  }));
}

export function OfficialSocial({
  accounts,
  profileUrls,
}: {
  accounts: PublicSocialAccount[];
  profileUrls?: PersonProfileUrls;
}) {
  const merged = useMemo(() => {
    const seen = new Set<string>();
    const out: PublicSocialAccount[] = [];
    for (const a of [...accounts, ...fromPersonUrls(profileUrls)]) {
      const key = normalizeUrl(a.profileUrl);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(a);
    }
    return out;
  }, [accounts, profileUrls]);

  if (!merged.length) return null;

  const verified = merged.filter((a) => a.officialBadge);
  const other = merged.filter((a) => !a.officialBadge);

  return (
    <section className="mt-8">
      {verified.length > 0 ? (
        <>
          <h2 className="font-kannada text-lg font-semibold text-text">Official Social</h2>
          <p className="mt-1 text-sm text-muted">Independently verified profiles</p>
          <ul className="mt-4 flex flex-wrap gap-3">{verified.map((a) => <SocialChip key={chipKey(a)} account={a} />)}</ul>
        </>
      ) : null}
      {other.length > 0 ? (
        <>
          <h2 className={`font-kannada text-lg font-semibold text-text ${verified.length ? 'mt-8' : ''}`}>
            Profiles
          </h2>
          <p className="mt-1 text-sm text-muted">Public profile links (not yet verified as official)</p>
          <ul className="mt-4 flex flex-wrap gap-3">{other.map((a) => <SocialChip key={chipKey(a)} account={a} />)}</ul>
        </>
      ) : null}
    </section>
  );
}

function chipKey(a: PublicSocialAccount) {
  return `${a.platform}-${a.profileUrl}`;
}

function SocialChip({ account: a }: { account: PublicSocialAccount }) {
  const Icon = ICONS[a.platform] ?? Globe;
  const label =
    a.platform === 'WEBSITE' && /wikipedia\.org/i.test(a.profileUrl)
      ? 'Wikipedia'
      : a.platform === 'IMDB'
        ? 'IMDb'
        : (LABELS[a.platform] ?? a.platform);
  return (
    <li>
      <a
        href={a.profileUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm transition hover:border-accent/40 hover:text-accent"
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
        {a.handle && a.platform !== 'WEBSITE' && a.platform !== 'IMDB' ? (
          <span className="max-w-28 truncate text-muted">@{a.handle.replace(/^@/, '')}</span>
        ) : null}
        {a.officialBadge ? (
          <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
            Official
          </span>
        ) : null}
        <ExternalLink className="h-3.5 w-3.5 text-muted" aria-hidden />
      </a>
    </li>
  );
}
