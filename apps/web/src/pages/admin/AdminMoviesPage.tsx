import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import { useMovieYears, useMovies } from '../../api/hooks.ts';
import { useLanguageStore } from '../../stores/languageStore.ts';
import { movieTitle } from '../../lib/localized.ts';
import { container } from '../../lib/layout.ts';
import { apiGet, apiPost, ApiClientError } from '../../api/client.ts';
import { adminMovieStatusLabel, adminMovieStatuses } from '../../lib/labels.ts';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'ANNOUNCED', label: 'Announced' },
  { value: 'READY', label: 'Upcoming' },
  { value: 'RELEASED', label: 'Released' },
  { value: 'PENDING_REVIEW', label: 'Pending review' },
];

type CreateStatus = (typeof adminMovieStatuses)[number]['value'];

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent';
const labelClass = 'block text-xs font-medium uppercase tracking-wider text-muted';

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

type ApiMovie = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  posterUrl?: string | null;
  status: string;
  year?: number | null;
  releaseDate?: string | null;
  verifiedReleaseDate?: string | null;
  publicationStatus?: string | null;
  tmdbId?: number | null;
  reviewAction?: 'CREATE_NEW_RECORD' | 'UPDATE_EXISTING';
  reviewActionLabel?: string;
  discoverySources?: string[];
  releaseDateSources?: string[];
};

function formatRelease(raw: string | null | undefined): string {
  if (!raw) return '—';
  try {
    return new Date(raw).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return String(raw).slice(0, 10);
  }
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
    return a - b;
  });
  return keys.map((k) => ({
    month: k === 0 ? null : k,
    label: k === 0 ? '' : MONTH_NAMES[k - 1]!,
    items: buckets.get(k) ?? [],
  }));
}

export default function AdminMoviesPage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const currentYear = new Date().getFullYear();
  const status = params.get('status') ?? '';
  const yearParam = params.get('year');
  const year = yearParam === 'all' ? undefined : yearParam ? yearParam : String(currentYear);
  const [agentMessage, setAgentMessage] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newTitleKn, setNewTitleKn] = useState('');
  const [newYear, setNewYear] = useState(String(currentYear));
  const [newReleaseDate, setNewReleaseDate] = useState('');
  const [newStatus, setNewStatus] = useState<CreateStatus>('READY');
  const [createMessage, setCreateMessage] = useState<string | null>(null);

  const runFullMovieAgent = useMutation({
    mutationFn: () =>
      apiPost<{
        ok: boolean;
        data: {
          stats: {
            found: number;
            missing: number;
            written: number;
            failed: number;
            stoppedForQuota: boolean;
          };
        };
      }>('/intelligence/run/full-movies', {
        dryRun: false,
        missingOnly: true,
        limit: null,
        year: null,
      }),
    onSuccess: (res) => {
      const s = res.data.stats;
      setAgentMessage(
        `Full Movie Finder done — written ${s.written} pending · found ${s.found} · no hit ${s.missing}${
          s.stoppedForQuota ? ' · stopped (YouTube quota)' : ''
        }. Approve candidates in each movie edit.`,
      );
    },
    onError: (err) => {
      setAgentMessage(err instanceof ApiClientError ? err.message : 'Full Movie Finder failed');
    },
  });

  const { data: yearsData } = useMovieYears();
  const yearOptions = (yearsData?.data ?? []) as { year: number; count: number }[];
  const totalFilms =
    (yearsData?.meta as { total?: number } | undefined)?.total ??
    yearOptions.reduce((sum, y) => sum + (y.count ?? 0), 0);

  const pendingFilter = status === 'PENDING_REVIEW';
  const publicMovies = useMovies({
    status: pendingFilter ? undefined : status || undefined,
    year: pendingFilter ? undefined : year,
    pageSize: '100',
  });
  const pendingMovies = useQuery({
    queryKey: ['admin-movies-pending'],
    queryFn: () =>
      apiGet<{ data: ApiMovie[]; pagination?: { total: number } }>(
        '/admin/movies?publicationStatus=PENDING_REVIEW&pageSize=100',
      ),
    enabled: pendingFilter,
  });
  const data = pendingFilter ? pendingMovies.data : publicMovies.data;
  const isLoading = pendingFilter ? pendingMovies.isLoading : publicMovies.isLoading;
  const isError = pendingFilter ? pendingMovies.isError : publicMovies.isError;
  const refetch = pendingFilter ? pendingMovies.refetch : publicMovies.refetch;
  const movies = (data?.data ?? []) as ApiMovie[];
  const filteredTotal = data?.pagination?.total ?? movies.length;
  const monthGroups =
    year && !pendingFilter ? groupByMonth(movies) : [{ month: null, label: '', items: movies }];

  const publicationAction = useMutation({
    mutationFn: ({
      idOrSlug,
      action,
    }: {
      idOrSlug: string;
      action: 'approve' | 'reject';
    }) => apiPost(`/admin/movies/${idOrSlug}/publication`, { action }),
    onSuccess: () => {
      void pendingMovies.refetch();
      void qc.invalidateQueries({ queryKey: ['admin-movies-pending-preview'] });
      setAgentMessage(null);
    },
    onError: (err) => {
      setAgentMessage(err instanceof ApiClientError ? err.message : 'Publication update failed');
    },
  });

  const approveAllPending = useMutation({
    mutationFn: () =>
      apiPost<{ data: { approved: number } }>('/admin/movies/publication/approve-all', {}),
    onSuccess: (res) => {
      void pendingMovies.refetch();
      void qc.invalidateQueries({ queryKey: ['admin-movies-pending-preview'] });
      setAgentMessage(`Approved ${res.data.approved} pending movie${res.data.approved === 1 ? '' : 's'}.`);
    },
    onError: (err) => {
      setAgentMessage(err instanceof ApiClientError ? err.message : 'Approve all failed');
    },
  });

  const createMovie = useMutation({
    mutationFn: () =>
      apiPost<{ data: { slug: string; titleEn: string } }>('/admin/movies', {
        titleEn: newTitleEn.trim(),
        titleKn: newTitleKn.trim() || null,
        year: newYear.trim() ? Number(newYear) : null,
        releaseDate: newReleaseDate.trim() || null,
        status: newStatus,
      }),
    onSuccess: (res) => {
      setCreateMessage(null);
      setShowAddForm(false);
      setNewTitleEn('');
      setNewTitleKn('');
      setNewYear(String(currentYear));
      setNewReleaseDate('');
      setNewStatus('READY');
      void qc.invalidateQueries({ queryKey: ['movies'] });
      void qc.invalidateQueries({ queryKey: ['movie-years'] });
      void navigate(`/admin/movies/${res.data.slug}`);
    },
    onError: (err) => {
      setCreateMessage(err instanceof ApiClientError ? err.message : 'Could not create movie');
    },
  });

  const onCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitleEn.trim()) {
      setCreateMessage('Title is required');
      return;
    }
    setCreateMessage(null);
    createMovie.mutate();
  };

  const setYear = (nextYear: string) => {
    const next = new URLSearchParams(params);
    if (nextYear === 'all') next.set('year', 'all');
    else next.set('year', nextYear);
    setParams(next);
  };

  return (
    <>
      <Seo title={`Admin | Chitrapata`} path="/admin" />
      <div className={`${container} py-10`}>
        <p className="font-kannada text-sm text-accent">ಚಿತ್ರಪಟ · Admin</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-kannada text-3xl font-semibold sm:text-4xl">{t('nav.movies')}</h1>
            <p className="mt-2 text-muted">
              Click a film to edit overview, poster, trailer, cast & crew.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setCreateMessage(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft"
            >
              <Plus size={16} aria-hidden="true" />
              {showAddForm ? 'Cancel' : 'Add movie'}
            </button>
            <Link to="/admin/gallery" className="text-muted hover:text-accent">
              Gallery
            </Link>
            <Link to="/admin/scripts" className="text-muted hover:text-accent">
              Scripts
            </Link>
            <Link to="/admin/agentic" className="text-muted hover:text-accent">
              Agentic
            </Link>
            <Link to="/admin/filmmaking" className="text-muted hover:text-accent">
              Filmmaking
            </Link>
            <Link to="/admin/social" className="text-muted hover:text-accent">
              Social
            </Link>
            <Link to="/admin/theatres" className="text-muted hover:text-accent">
              Theatres
            </Link>
            <Link to="/admin/settings" className="text-muted hover:text-accent">
              Configuration
            </Link>
          </div>
        </div>

        {showAddForm ? (
          <form
            onSubmit={onCreateSubmit}
            className="mt-6 space-y-4 rounded-xl border border-border/60 bg-surface/40 px-4 py-5"
          >
            <div>
              <h2 className="font-display text-lg font-semibold">Add movie manually</h2>
              <p className="mt-1 text-sm text-muted">
                Creates a public catalogue entry. You can add poster, trailer, cast, and synopsis on
                the edit page next.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className={labelClass}>Title (English)</span>
                <input
                  required
                  value={newTitleEn}
                  onChange={(e) => setNewTitleEn(e.target.value)}
                  className={fieldClass}
                  placeholder="Film title"
                />
              </label>
              <label>
                <span className={labelClass}>Title (Kannada)</span>
                <input
                  value={newTitleKn}
                  onChange={(e) => setNewTitleKn(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label>
                <span className={labelClass}>Status</span>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as CreateStatus)}
                  className={fieldClass}
                >
                  {adminMovieStatuses.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className={labelClass}>Year</span>
                <input
                  type="number"
                  min={1930}
                  max={2100}
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label>
                <span className={labelClass}>Release date</span>
                <input
                  type="date"
                  value={newReleaseDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setNewReleaseDate(next);
                    if (next) {
                      setNewYear(next.slice(0, 4));
                      const today = new Date().toLocaleDateString('en-CA');
                      if (next <= today && (newStatus === 'READY' || newStatus === 'ANNOUNCED')) {
                        setNewStatus('RELEASED');
                      } else if (next > today && newStatus === 'RELEASED') {
                        setNewStatus('READY');
                      }
                    }
                  }}
                  className={fieldClass}
                />
              </label>
            </div>
            {createMessage ? <p className="text-sm text-red-700">{createMessage}</p> : null}
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={createMovie.isPending || !newTitleEn.trim()}
                className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
              >
                {createMovie.isPending ? 'Creating…' : 'Create & edit'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setCreateMessage(null);
                }}
                className="rounded-xl border border-border px-4 py-2.5 text-sm text-muted transition hover:border-cinema hover:text-cinema"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}
        {totalFilms > 0 ? (
          <p className="mt-2 text-lg font-medium text-text tabular-nums">
            {t('movies.totalFilms', { count: totalFilms })}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-border/60 bg-surface/40 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-text">Full Movie Finder</p>
            <p className="mt-0.5 text-xs text-muted">
              Find YouTube full movies for all catalogue titles still missing a link (PENDING until you
              approve).
            </p>
          </div>
          <button
            type="button"
            disabled={runFullMovieAgent.isPending}
            onClick={() => {
              if (
                !window.confirm(
                  'Run Full Movie Finder for ALL movies missing a full-movie link? This can take a long time and use YouTube API quota.',
                )
              ) {
                return;
              }
              setAgentMessage(null);
              runFullMovieAgent.mutate();
            }}
            className="shrink-0 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
          >
            {runFullMovieAgent.isPending ? 'Running for all movies…' : 'Run for all movies'}
          </button>
          <Link
            to="/admin/agentic"
            className="shrink-0 text-xs text-muted hover:text-accent"
          >
            Options / dry-run →
          </Link>
        </div>
        {agentMessage ? (
          <p
            className={`mt-3 text-sm ${runFullMovieAgent.isError ? 'text-red-700' : 'text-accent'}`}
          >
            {agentMessage}
          </p>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <label className="text-sm font-medium text-muted" htmlFor="admin-movie-year">
            {t('movies.year')}
          </label>
          <select
            id="admin-movie-year"
            value={year ?? 'all'}
            onChange={(e) => setYear(e.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent"
          >
            <option value="all">{t('movies.allYears')}</option>
            {(yearOptions.length ? yearOptions : [{ year: currentYear, count: 0 }]).map((y) => (
              <option key={y.year} value={String(y.year)}>
                {y.year}
                {y.count ? ` (${y.count})` : ''}
              </option>
            ))}
          </select>
          <span className="text-sm text-muted tabular-nums">{t('movies.filmsCount', { count: filteredTotal })}</span>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value || 'all'}
                type="button"
                onClick={() => {
                  const next = new URLSearchParams(params);
                  if (f.value) next.set('status', f.value);
                  else next.delete('status');
                  if (f.value === 'ANNOUNCED') next.set('year', 'all');
                  else if (!next.get('year')) next.set('year', String(currentYear));
                  setParams(next);
                }}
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
          {pendingFilter && movies.length > 0 ? (
            <button
              type="button"
              disabled={approveAllPending.isPending || publicationAction.isPending}
              onClick={() => {
                if (
                  !window.confirm(
                    `Approve all ${filteredTotal} pending movie${filteredTotal === 1 ? '' : 's'} for the public catalogue?\n\nEach item is a Create new catalogue record action.`,
                  )
                ) {
                  return;
                }
                setAgentMessage(null);
                approveAllPending.mutate();
              }}
              className="shrink-0 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
            >
              {approveAllPending.isPending ? 'Approving…' : 'Approve all creates'}
            </button>
          ) : null}
        </div>

        {pendingFilter ? (
          <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-muted">
            <p className="font-medium text-text">Pending catalogue movies — review queue</p>
            <p className="mt-1">
              Each card is a specific movie. Action is always{' '}
              <span className="font-medium text-text">Create new catalogue record</span> (agent
              proposed a new title). Approve publishes it; Reject keeps it out of the public
              catalogue. Release dates use <span className="font-medium text-text">TMDB</span> as
              primary evidence and{' '}
              <span className="font-medium text-text">Times of India Kannada</span> as the second
              source.
            </p>
          </div>
        ) : null}

        {isLoading ? (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="aspect-2/3 rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
        ) : movies.length === 0 ? (
          <EmptyState title={t('common.empty')} />
        ) : (
          <div className="mt-10 space-y-12">
            {monthGroups.map((group) => (
              <section key={group.month ?? 'tba'}>
                {year && group.label ? (
                  <h2 className="mb-4 font-display text-xl font-semibold tracking-tight text-text">
                    {group.label} {year}
                  </h2>
                ) : year && !group.label ? (
                  <h2 className="mb-4 font-display text-xl font-semibold tracking-tight text-text">
                    {t('movies.monthUntitled')}
                  </h2>
                ) : null}
                <ul
                  className={
                    pendingFilter
                      ? 'grid gap-4 sm:grid-cols-1 md:grid-cols-2'
                      : 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
                  }
                >
                  {group.items.map((movie) => (
                    <li
                      key={movie.id}
                      className={
                        pendingFilter
                          ? 'rounded-xl border border-border/60 bg-surface/40 p-4'
                          : undefined
                      }
                    >
                      {pendingFilter ? (
                        <div className="space-y-3">
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-muted">Movie</p>
                            <h3 className="mt-0.5 font-kannada text-lg font-semibold text-text">
                              <Link
                                to={`/admin/movies/${movie.slug}`}
                                className="hover:text-accent"
                              >
                                {movieTitle(movie, language)}
                              </Link>
                            </h3>
                            <p className="mt-1 text-xs text-muted">
                              {adminMovieStatusLabel(movie.status || 'ANNOUNCED')}
                              {movie.year ? ` · ${movie.year}` : ''}
                              {movie.releaseDate
                                ? ` · listed ${formatRelease(movie.releaseDate)}`
                                : ''}
                            </p>
                          </div>
                          <div className="rounded-lg border border-border/50 bg-bg/40 px-3 py-2 text-xs">
                            <p>
                              <span className="text-muted">Action:</span>{' '}
                              <span className="font-semibold text-accent">
                                {movie.reviewActionLabel ?? 'Create new catalogue record'}
                              </span>
                            </p>
                            <p className="mt-1 text-muted">
                              Approve = publish this new movie. Reject = do not create a public
                              listing (record stays rejected).
                            </p>
                            <p className="mt-2 text-muted">
                              Release date sources:{' '}
                              <span className="text-text">TMDB (primary)</span>
                              {' · '}
                              <span className="text-text">Times of India Kannada (second)</span>
                              {(movie.releaseDateSources?.length ?? 0) > 0
                                ? ` · seen: ${movie.releaseDateSources!.join(', ')}`
                                : movie.tmdbId
                                  ? ' · TMDB id linked'
                                  : ''}
                            </p>
                            {(movie.discoverySources?.length ?? 0) > 0 ? (
                              <p className="mt-1 text-muted">
                                Discovered via: {movie.discoverySources!.join(', ')}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={publicationAction.isPending || approveAllPending.isPending}
                              onClick={() =>
                                publicationAction.mutate({ idOrSlug: movie.id, action: 'approve' })
                              }
                              className="flex-1 rounded-lg border border-ink px-2 py-1.5 text-xs font-medium hover:bg-ink hover:text-canvas disabled:opacity-50"
                            >
                              Approve create
                            </button>
                            <button
                              type="button"
                              disabled={publicationAction.isPending || approveAllPending.isPending}
                              onClick={() => {
                                if (
                                  !window.confirm(
                                    `Reject create for “${movie.titleEn}”? It will not appear in the public catalogue.`,
                                  )
                                ) {
                                  return;
                                }
                                publicationAction.mutate({ idOrSlug: movie.id, action: 'reject' });
                              }}
                              className="flex-1 rounded-lg border border-border px-2 py-1.5 text-xs text-muted hover:border-ink hover:text-ink disabled:opacity-50"
                            >
                              Reject create
                            </button>
                            <Link
                              to={`/admin/movies/${movie.slug}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-xs text-muted hover:text-accent"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </Link>
                          </div>
                        </div>
                      ) : (
                        <>
                          <Link to={`/admin/movies/${movie.slug}`} className="group relative block">
                            <div className="aspect-2/3 overflow-hidden rounded-xl bg-surface-2 shadow-[0_12px_28px_-16px_rgba(20,36,28,0.4)] ring-1 ring-border/50">
                              {movie.posterUrl ? (
                                <img
                                  src={movie.posterUrl}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-xs text-muted">
                                  No poster
                                </div>
                              )}
                              <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-accent px-2 py-1 text-[10px] font-semibold text-[#14241c] opacity-0 transition group-hover:opacity-100">
                                <Pencil className="h-3 w-3" />
                                Edit
                              </span>
                            </div>
                            <h3 className="mt-3 font-kannada text-base font-medium group-hover:text-accent">
                              {movieTitle(movie, language)}
                            </h3>
                            <p className="text-xs uppercase tracking-wider text-muted">
                              {adminMovieStatusLabel(movie.status || 'ANNOUNCED')}
                              {movie.year ? ` · ${movie.year}` : ''}
                            </p>
                          </Link>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
