import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { fetchPeople } from '../api/fallback.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';
import { AdminEditIcon } from '../components/auth/AdminEditControls.tsx';

const PROFESSIONS = [
  '',
  'ACTOR',
  'ACTRESS',
  'DIRECTOR',
  'WRITER',
  'PRODUCER',
  'CINEMATOGRAPHER',
  'EDITOR',
  'MUSIC_DIRECTOR',
];

const PAGE_SIZE = 500;

type Person = {
  id: string;
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  portraitUrl?: string | null;
  roles?: { profession: string }[];
  _count?: { galleryImages?: number; castCredits?: number };
};

type PeopleResponse = {
  data: Person[];
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
};

export default function PeoplePage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const [params, setParams] = useSearchParams();
  const profession = params.get('profession') ?? '';
  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<Person[]>([]);

  useEffect(() => {
    setPage(1);
    setAccumulated([]);
  }, [profession]);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ['people', { profession: profession || undefined, page: String(page), pageSize: String(PAGE_SIZE) }],
    queryFn: () =>
      fetchPeople({
        profession: profession || undefined,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      }) as Promise<PeopleResponse>,
    retry: 0,
  });

  useEffect(() => {
    if (!data?.data) return;
    setAccumulated((prev) => {
      if (page === 1) return data.data;
      const seen = new Set(prev.map((p) => p.id));
      return [...prev, ...data.data.filter((p) => !seen.has(p.id))];
    });
  }, [data, page]);

  const total = data?.pagination?.total ?? accumulated.length;
  const totalPages = data?.pagination?.totalPages ?? 1;
  const hasMore = page < totalPages;
  const people = accumulated;

  // Keep fetching until the full directory is loaded
  useEffect(() => {
    if (!data?.pagination) return;
    if (isFetching || isLoading) return;
    if (page < data.pagination.totalPages) {
      setPage((p) => p + 1);
    }
  }, [data?.pagination, page, isFetching, isLoading]);

  return (
    <>
      <Seo title={`${t('nav.people')} | ಚಿತ್ರಪಟ`} path="/people" />
      <div className={`${container} py-10`}>
        <h1 className="font-kannada text-3xl font-semibold sm:text-4xl">{t('nav.people')}</h1>
        <p className="mt-2 text-sm text-muted">
          {isLoading && page === 1 ? 'Loading…' : `${total.toLocaleString()} profiles`}
          {profession ? ` · ${profession.replaceAll('_', ' ')}` : ''}
        </p>
        <div className="mt-6 flex gap-2 overflow-x-auto scrollbar-hide">
          {PROFESSIONS.map((p) => (
            <button
              key={p || 'all'}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(params);
                if (p) next.set('profession', p);
                else next.delete('profession');
                setParams(next);
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs ${
                profession === p
                  ? 'border-accent bg-accent font-semibold text-[#14241c]'
                  : 'border-border bg-surface text-muted'
              }`}
            >
              {p ? p.replaceAll('_', ' ') : 'All'}
            </button>
          ))}
        </div>
        {isLoading && page === 1 ? (
          <ul className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-3/4 w-full rounded-xl" />
            ))}
          </ul>
        ) : isError && people.length === 0 ? (
          <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
        ) : people.length === 0 ? (
          <EmptyState title={t('common.empty')} />
        ) : (
          <>
            <ul className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {people.map((person) => {
                const name = language === 'kn' ? person.nameKn || person.nameEn : person.nameEn;
                const photos = person._count?.galleryImages ?? 0;
                const films = person._count?.castCredits ?? 0;
                const roles =
                  person.roles?.map((r) => r.profession.replaceAll('_', ' ')).join(' · ') || null;
                return (
                  <li key={person.id} className="relative">
                    <Link
                      to={`/people/${person.slug}`}
                      className="group block overflow-hidden rounded-xl border border-border bg-surface transition hover:border-accent/50"
                    >
                      <div className="aspect-3/4 bg-surface-2">
                        {person.portraitUrl ? (
                          <img
                            src={person.portraitUrl}
                            alt={name}
                            loading="lazy"
                            className="h-full w-full object-cover object-top transition group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-wider text-muted">
                            No photo
                          </div>
                        )}
                      </div>
                      <div className="p-3">
                        <p className="truncate font-medium group-hover:text-accent">{name}</p>
                        <p className="mt-1 truncate text-[11px] text-muted">
                          {photos > 0 || films > 0
                            ? `${photos.toLocaleString()} photos · ${films.toLocaleString()} films`
                            : roles || '—'}
                        </p>
                      </div>
                    </Link>
                    <AdminEditIcon to={`/admin/gallery/${person.slug}`} label="Edit person" />
                  </li>
                );
              })}
            </ul>
            {hasMore || isFetching ? (
              <p className="mt-8 text-center text-xs text-muted">
                Loading… {people.length} of {total}
              </p>
            ) : total > PAGE_SIZE ? (
              <p className="mt-8 text-center text-xs text-muted">Showing all {total}</p>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
