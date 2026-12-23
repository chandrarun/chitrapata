import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { fetchMovies, fetchMovieYears } from '../api/fallback.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { movieTitle } from '../lib/localized.ts';
import { container } from '../lib/layout.ts';
import { moviePosterUrls, RotatingPoster } from '../components/movies/RotatingPoster.tsx';
import { AdminEditIcon } from '../components/auth/AdminEditControls.tsx';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'RELEASED', label: 'Released' },
];

const MONTH_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEPT',
  'OCT',
  'NOV',
  'DEC',
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const PAGE_SIZE = 100;

const RELEASED_STATUSES = new Set(['RELEASED', 'THEATRICAL', 'OTT', 'COMPLETED']);

type ApiMovie = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  posterUrl?: string | null;
  posters?: { id?: string; url: string; isPrimary?: boolean; sortOrder?: number }[];
  status: string;
  year?: number | null;
  releaseDate?: string | null;
  verifiedReleaseDate?: string | null;
};

type MoviesResponse = {
  data: ApiMovie[];
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
};

function catalogueStatusLabel(status: string): 'Upcoming' | 'Released' {
  return RELEASED_STATUSES.has(status.toUpperCase()) ? 'Released' : 'Upcoming';
}

function catalogueDateLabel(movie: ApiMovie): string | null {
  const raw = movie.verifiedReleaseDate || movie.releaseDate;
  if (raw) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return `${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    }
  }
  return movie.year != null ? String(movie.year) : null;
}

function catalogueMeta(movie: ApiMovie): string {
  const parts = [catalogueStatusLabel(movie.status), catalogueDateLabel(movie)].filter(Boolean);
  return parts.join(' · ');
}

function movieMonth(m: ApiMovie): number | null {
  const raw = m.verifiedReleaseDate || m.releaseDate;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.getUTCMonth() + 1;
}

function groupByMonth(movies: ApiMovie[]): { month: number | null; label: string; items: ApiMovie[] }[] {
  const buckets = new Map<number | 0, ApiMovie[]>();
  for (const m of movies) {
    const mo = movieMonth(m);
    const key = mo ?? 0;
    const list = buckets.get(key) ?? [];
    list.push(m);
    buckets.set(key, list);
  }
  const keys = [...buckets.keys()].sort((a, b) => {
    if (a === 0) return 1;
    if (b === 0) return -1;
    return b - a;
  });
  return keys.map((k) => ({
    month: k === 0 ? null : k,
    label: k === 0 ? '' : MONTH_NAMES[k - 1]!,
    items: buckets.get(k) ?? [],
  }));
}

export default function MoviesPage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const yearParam = params.get('year');
  const yearFromParam = params.get('yearFrom');
  const yearToParam = params.get('yearTo');

  const { data: yearsData } = useQuery({
    queryKey: ['movies', 'years'],
    queryFn: fetchMovieYears,
    staleTime: 60_000,
    retry: 0,
  });
  const yearOptions = (yearsData?.data ?? []) as { year: number; count: number }[];
  const yearSet = useMemo(() => new Set(yearOptions.map((y) => y.year)), [yearOptions]);
  const totalFilms =
    (yearsData?.meta as { total?: number } | undefined)?.total ??
    yearOptions.reduce((sum, y) => sum + (y.count ?? 0), 0);

  // Resolve year filters: exact year, decade range, or all
  const { year, yearFrom, yearTo, selectValue, rangeLabel } = useMemo(() => {
    if (yearFromParam || yearToParam) {
      const from = yearFromParam && Number.isFinite(Number(yearFromParam)) ? yearFromParam : undefined;
      const to = yearToParam && Number.isFinite(Number(yearToParam)) ? yearToParam : undefined;
      return {
        year: undefined as string | undefined,
        yearFrom: from,
        yearTo: to,
        selectValue: 'all',
        rangeLabel: from && to ? `${from}–${to}` : from ? `${from}+` : to ? `≤${to}` : null,
      };
    }
    if (!yearParam || yearParam === 'all') {
      return {
        year: undefined as string | undefined,
        yearFrom: undefined as string | undefined,
        yearTo: undefined as string | undefined,
        selectValue: 'all',
        rangeLabel: null as string | null,
      };
    }
    const y = Number(yearParam);
    if (!Number.isFinite(y)) {
      return {
        year: undefined,
        yearFrom: undefined,
        yearTo: undefined,
        selectValue: 'all',
        rangeLabel: null,
      };
    }
    // Decade shorthand (e.g. timeline “1930s” → year=1930) when that year isn't in the directory
    if (!yearSet.has(y) && y % 10 === 0) {
      return {
        year: undefined,
        yearFrom: String(y),
        yearTo: String(y + 9),
        selectValue: 'all',
        rangeLabel: `${y}–${y + 9}`,
      };
    }
    return {
      year: String(y),
      yearFrom: undefined,
      yearTo: undefined,
      selectValue: String(y),
      rangeLabel: null,
    };
  }, [yearParam, yearFromParam, yearToParam, yearSet]);

  const [page, setPage] = useState(1);
  const [accumulated, setAccumulated] = useState<ApiMovie[]>([]);

  const filterKey = `${status}|${year ?? ''}|${yearFrom ?? ''}|${yearTo ?? ''}`;
  useEffect(() => {
    setPage(1);
    setAccumulated([]);
  }, [filterKey]);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: [
      'movies',
      {
        status: status || undefined,
        year,
        yearFrom,
        yearTo,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      },
    ],
    queryFn: () =>
      fetchMovies({
        status: status || undefined,
        year,
        yearFrom,
        yearTo,
        page: String(page),
        pageSize: String(PAGE_SIZE),
      }) as Promise<MoviesResponse>,
    retry: 0,
  });

  useEffect(() => {
    if (!data?.data) return;
    setAccumulated((prev) => {
      if (page === 1) return data.data;
      const seen = new Set(prev.map((m) => m.id));
      return [...prev, ...data.data.filter((m) => !seen.has(m.id))];
    });
  }, [data, page]);

  const movies = accumulated;
  const filteredTotal = data?.pagination?.total ?? movies.length;
  const totalPages = data?.pagination?.totalPages ?? 1;
  const hasMore = page < totalPages;
  const singleYear = Boolean(year);
  const monthGroups = singleYear
    ? groupByMonth(movies)
    : [{ month: null, label: '', items: movies }];

  const setYear = (nextYear: string) => {
    const next = new URLSearchParams(params);
    next.delete('yearFrom');
    next.delete('yearTo');
    if (nextYear === 'all') next.delete('year');
    else next.set('year', nextYear);
    setParams(next);
  };

  const setStatus = (nextStatus: string) => {
    const next = new URLSearchParams(params);
    if (nextStatus) next.set('status', nextStatus);
    else next.delete('status');
    setParams(next);
  };

  const clearRange = () => {
    const next = new URLSearchParams(params);
    next.delete('yearFrom');
    next.delete('yearTo');
    next.delete('year');
    setParams(next);
  };

  return (
    <>
      <Seo title={`${t('nav.movies')} | ಚಿತ್ರಪಟ`} path="/movies" />
      <div className={`${container} py-10`}>
        <h1 className="font-kannada text-3xl font-semibold sm:text-4xl">{t('nav.movies')}</h1>
        <p className="mt-2 text-muted">{t('movies.directory')}</p>
        {totalFilms > 0 ? (
          <p className="mt-2 text-lg font-medium text-text tabular-nums">
            {t('movies.totalFilms', { count: totalFilms })}
          </p>
        ) : null}
        <p className="mt-1 text-xs text-muted">{t('movies.talkieEra')}</p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium text-muted" htmlFor="movie-year">
            {t('movies.year')}
          </label>
          <select
            id="movie-year"
            value={selectValue}
            onChange={(e) => setYear(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent"
          >
            <option value="all">{t('movies.allYears')}</option>
            {yearOptions.map((y) => (
              <option key={y.year} value={String(y.year)}>
                {y.year}
                {y.count ? ` (${y.count})` : ''}
              </option>
            ))}
          </select>
          {rangeLabel ? (
            <button
              type="button"
              onClick={clearRange}
              className="rounded-full border border-accent/50 bg-accent/15 px-3 py-1 text-xs font-medium text-accent"
            >
              Era {rangeLabel} ×
            </button>
          ) : null}
          <span className="text-sm text-muted tabular-nums">
            {t('movies.filmsCount', { count: filteredTotal })}
          </span>
        </div>

        <div className="mt-6 flex gap-2 overflow-x-auto scrollbar-hide pb-2">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value || 'all'}
              type="button"
              onClick={() => setStatus(f.value)}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm transition-colors ${
                status === f.value
                  ? 'border-accent bg-accent font-semibold text-[#14241c]'
                  : 'border-border bg-surface text-muted hover:border-accent/40 hover:text-text'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {isLoading && page === 1 ? (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="aspect-2/3 rounded-xl" />
            ))}
          </div>
        ) : isError && movies.length === 0 ? (
          <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
        ) : movies.length === 0 ? (
          <EmptyState
            title={t('common.empty')}
            description={
              year
                ? `No Kannada films found for ${year}. Try another year.`
                : rangeLabel
                  ? `No Kannada films found for ${rangeLabel}. Try another era or year.`
                  : status
                    ? 'No films match this status. Try All or another filter.'
                    : 'Try changing your filters.'
            }
          />
        ) : (
          <div className="mt-10 space-y-12">
            {monthGroups.map((group) => (
              <section key={group.month ?? 'all'}>
                {singleYear && group.label ? (
                  <h2 className="mb-4 font-display text-xl font-semibold tracking-tight text-text">
                    {group.label} {year}
                  </h2>
                ) : singleYear && !group.label ? (
                  <h2 className="mb-4 font-display text-xl font-semibold tracking-tight text-text">
                    {t('movies.monthUntitled')}
                  </h2>
                ) : null}
                <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {group.items.map((movie) => {
                    const urls = moviePosterUrls(movie);
                    return (
                      <li key={movie.id} className="relative">
                        <Link to={`/movies/${movie.slug}`} className="group block">
                          <div className="aspect-2/3 overflow-hidden rounded-xl bg-surface-2 shadow-[0_12px_28px_-16px_rgba(20,36,28,0.4)] ring-1 ring-border/50">
                            {urls.length > 0 ? (
                              <RotatingPoster
                                urls={urls}
                                className="h-full w-full transition duration-500 group-hover:scale-105"
                                showDots={urls.length > 1}
                              />
                            ) : null}
                          </div>
                          <h3 className="mt-3 line-clamp-2 font-kannada text-base font-medium group-hover:text-accent">
                            {movieTitle(movie, language)}
                          </h3>
                          <p className="text-xs uppercase tracking-wider text-muted">
                            {catalogueMeta(movie)}
                          </p>
                        </Link>
                        <AdminEditIcon to={`/admin/movies/${movie.slug}`} label="Edit movie" />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {hasMore ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={isFetching}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-border bg-surface px-5 py-2.5 text-sm font-medium text-text transition hover:border-accent hover:text-accent disabled:opacity-50"
                >
                  {isFetching ? 'Loading…' : `Load more (${movies.length} of ${filteredTotal})`}
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
