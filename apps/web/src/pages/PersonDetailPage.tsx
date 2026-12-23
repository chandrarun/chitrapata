import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { OfficialSocial } from '../components/people/OfficialSocial.tsx';
import { usePerson, usePersonSocialAccounts } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';
import { cn } from '../lib/cn.ts';
import { AdminEditLink } from '../components/auth/AdminEditControls.tsx';

type Person = {
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  bioEn?: string | null;
  bioKn?: string | null;
  portraitUrl?: string | null;
  wikipediaUrl?: string | null;
  instagramUrl?: string | null;
  twitterUrl?: string | null;
  imdbUrl?: string | null;
  roles?: { profession: string }[];
  castCredits?: {
    character?: string | null;
    movie: {
      slug: string;
      titleEn: string;
      titleKn?: string | null;
      posterUrl?: string | null;
      year?: number | null;
    };
  }[];
  crewCredits?: {
    credit?: string | null;
    role?: string;
    movie: {
      slug: string;
      titleEn: string;
      titleKn?: string | null;
      posterUrl?: string | null;
      year?: number | null;
    };
  }[];
  galleryImages?: {
    image: {
      id: string;
      src: string;
      captionEn?: string | null;
      captionKn?: string | null;
    };
  }[];
};

type Tab = 'photos' | 'filmography';

export default function PersonDetailPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { data, isLoading, isError, refetch } = usePerson(slug);
  const social = usePersonSocialAccounts(slug);
  const person = data?.data as Person | undefined;
  const photos = useMemo(
    () => (person?.galleryImages ?? []).map((g) => g.image).filter((img) => Boolean(img?.src)),
    [person?.galleryImages],
  );

  const filmography = useMemo(() => {
    if (!person) return [];
    const cast = (person.castCredits ?? []).map((c) => ({
      key: `cast-${c.movie.slug}`,
      kind: 'cast' as const,
      character: c.character,
      movie: c.movie,
    }));
    const crew = (person.crewCredits ?? []).map((c) => ({
      key: `crew-${c.movie.slug}-${c.role ?? c.credit ?? ''}`,
      kind: 'crew' as const,
      character: c.credit ?? c.role?.replaceAll('_', ' ') ?? null,
      movie: c.movie,
    }));
    const bySlug = new Map<string, (typeof cast)[number] | (typeof crew)[number]>();
    for (const row of [...cast, ...crew]) {
      if (!bySlug.has(row.movie.slug) || row.kind === 'cast') bySlug.set(row.movie.slug, row);
    }
    return [...bySlug.values()].sort(
      (a, b) => (b.movie.year ?? 0) - (a.movie.year ?? 0) || a.movie.titleEn.localeCompare(b.movie.titleEn),
    );
  }, [person]);

  const [tab, setTab] = useState<Tab>('photos');
  const [lightbox, setLightbox] = useState<string | null>(null);

  useEffect(() => {
    if (!person) return;
    if (photos.length === 0 && filmography.length > 0) setTab('filmography');
    else setTab('photos');
  }, [person?.slug]); // eslint-disable-line react-hooks/exhaustive-deps — only on person change

  if (isLoading)
    return (
      <div className={`${container} py-10`}>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  if (isError || !person) {
    return (
      <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
    );
  }

  const name = language === 'kn' ? person.nameKn || person.nameEn : person.nameEn;
  const bio = language === 'kn' ? person.bioKn || person.bioEn : person.bioEn || person.bioKn;

  return (
    <>
      <Seo
        title={`${name} | ಚಿತ್ರಪಟ`}
        description={bio ?? undefined}
        path={`/people/${person.slug}`}
        image={person.portraitUrl ?? undefined}
      />
      <div className={`${container} py-10`}>
        <div className="flex flex-col gap-6 sm:gap-8 md:flex-row">
          {person.portraitUrl ? (
            <img
              src={person.portraitUrl}
              alt=""
              className="mx-auto aspect-3/4 w-40 max-w-full rounded-2xl object-cover object-top sm:mx-0 sm:w-48 md:w-64"
            />
          ) : (
            <div className="mx-auto flex aspect-3/4 h-auto w-40 items-center justify-center rounded-2xl bg-surface-2 text-xs uppercase tracking-wider text-muted sm:mx-0 sm:w-48 md:w-64">
              No portrait
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="min-w-0 break-words font-kannada text-3xl font-semibold sm:text-4xl">{name}</h1>
              <AdminEditLink to={`/admin/gallery/${person.slug}`} label="Edit" />
            </div>
            <p className="mt-2 text-sm text-accent">
              {person.roles?.map((r) => r.profession.replaceAll('_', ' ')).join(' · ')}
            </p>
            {bio ? <p className="mt-6 max-w-2xl text-muted leading-relaxed">{bio}</p> : null}
            <OfficialSocial
              accounts={social.data?.data ?? []}
              profileUrls={{
                wikipediaUrl: person.wikipediaUrl,
                instagramUrl: person.instagramUrl,
                twitterUrl: person.twitterUrl,
                imdbUrl: person.imdbUrl,
              }}
            />
          </div>
        </div>

        <div className="mt-12 border-b border-border">
          <nav className="flex gap-6" aria-label="Person sections">
            {(
              [
                ['photos', 'Photos', photos.length],
                ['filmography', 'Filmography', filmography.length],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  'border-b-2 pb-3 text-sm font-medium transition',
                  tab === id
                    ? 'border-accent text-text'
                    : 'border-transparent text-muted hover:text-text',
                )}
              >
                {label}
                <span className="ml-2 tabular-nums text-muted">{count}</span>
              </button>
            ))}
          </nav>
        </div>

        {tab === 'photos' ? (
          <section className="mt-8" aria-labelledby="person-photos">
            <h2 id="person-photos" className="sr-only">
              Photos
            </h2>
            {photos.length === 0 ? (
              <p className="py-10 text-sm text-muted">No photos uploaded yet.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {photos.map((img) => (
                  <li key={img.id}>
                    <button
                      type="button"
                      className="group block w-full overflow-hidden rounded-xl bg-surface-2 ring-1 ring-border/50"
                      onClick={() => setLightbox(img.src)}
                    >
                      <img
                        src={img.src}
                        alt={img.captionEn ?? name}
                        loading="lazy"
                        className="aspect-3/4 w-full object-cover transition group-hover:scale-[1.02]"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section className="mt-8" aria-labelledby="person-filmography">
            <h2 id="person-filmography" className="sr-only">
              Filmography
            </h2>
            {filmography.length === 0 ? (
              <p className="py-10 text-sm text-muted">No film credits yet.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {filmography.map((c) => (
                  <li key={c.key}>
                    <Link to={`/movies/${c.movie.slug}`} className="group block">
                      <div className="aspect-2/3 overflow-hidden rounded-xl bg-surface-2">
                        {c.movie.posterUrl ? (
                          <img
                            src={c.movie.posterUrl}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover transition group-hover:scale-[1.02]"
                          />
                        ) : null}
                      </div>
                      <p className="mt-2 font-kannada group-hover:text-accent">
                        {language === 'kn' ? c.movie.titleKn || c.movie.titleEn : c.movie.titleEn}
                      </p>
                      {c.character ? (
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted">{c.character}</p>
                      ) : null}
                      {c.movie.year ? (
                        <p className="text-[11px] tabular-nums text-muted">{c.movie.year}</p>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {lightbox ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setLightbox(null);
          }}
        >
          <button
            type="button"
            className="absolute top-4 right-4 rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white"
            onClick={() => setLightbox(null)}
          >
            Close
          </button>
          <img
            src={lightbox}
            alt=""
            className="max-h-[90vh] max-w-[90vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
    </>
  );
}
