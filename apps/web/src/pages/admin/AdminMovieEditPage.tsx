import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import { apiDelete, apiGet, apiPatch, apiPost, apiPostForm, ApiClientError } from '../../api/client.ts';
import { container } from '../../lib/layout.ts';
import { PersonAutocomplete } from '../../components/admin/PersonAutocomplete.tsx';

const STATUSES = ['READY', 'RELEASED', 'COMPLETED'] as const;

const CREW_DEPARTMENTS = [
  'DIRECTOR',
  'WRITER',
  'PRODUCER',
  'MUSIC_DIRECTOR',
  'CINEMATOGRAPHER',
  'EDITOR',
  'SOUND_DESIGNER',
  'PRODUCTION_DESIGNER',
  'COSTUME_DESIGNER',
  'MAKEUP_ARTIST',
  'VFX',
  'STUNT_COORDINATOR',
  'CHOREOGRAPHER',
  'OTHER_TECHNICIAN',
] as const;

type CastRow = {
  personId?: string;
  personName: string;
  /** Only sent for people being added to the directory. */
  profession: 'ACTOR' | 'ACTRESS';
  character: string;
  billing: number;
};

type CrewRow = {
  personId?: string;
  personName: string;
  role: (typeof CREW_DEPARTMENTS)[number];
  credit: string;
};

type PosterRow = {
  id: string;
  url: string;
  label?: string | null;
  sortOrder: number;
  isPrimary: boolean;
};

function toDateInputValue(value: string | Date | null | undefined): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

type AdminMovie = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  synopsisEn?: string | null;
  synopsisKn?: string | null;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  status: string;
  year?: number | null;
  releaseDate?: string | null;
  certification?: string | null;
  runtimeMinutes?: number | null;
  posters?: PosterRow[];
  cast: {
    id: string;
    character?: string | null;
    billing: number;
    person: { id: string; nameEn: string; slug: string };
  }[];
  crew: {
    id: string;
    role: string;
    credit?: string | null;
    person: { id: string; nameEn: string; slug: string };
  }[];
  videos: {
    id: string;
    titleEn: string;
    url: string;
    type: string;
    reviewStatus?: string | null;
    channelTitle?: string | null;
    durationSeconds?: number | null;
  }[];
};

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent';
const labelClass = 'block text-xs font-medium uppercase tracking-wider text-muted';
const btnPrimary =
  'rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50';
const btnGhost = 'rounded-xl border border-border px-3 py-1.5 text-xs text-muted transition hover:border-cinema hover:text-cinema';

function youtubeIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.hostname.includes('youtube.com')) {
      return (
        u.searchParams.get('v') ||
        u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ||
        null
      );
    }
  } catch {
    /* ignore */
  }
  return null;
}

const PROMO_VIDEOS = [
  { type: 'TITLE_ANNOUNCEMENT', field: 'titleAnnouncementUrl', label: 'Title announcement' },
  { type: 'TEASER', field: 'teaserUrl', label: 'Teaser' },
  { type: 'TRAILER', field: 'trailerUrl', label: 'Trailer' },
] as const;

type PromoType = (typeof PROMO_VIDEOS)[number]['type'];

function promoVideoFor(videos: AdminMovie['videos'], type: PromoType) {
  const usable = videos.filter((v) => v.type === type && v.reviewStatus !== 'REJECTED');
  return usable.find((v) => v.reviewStatus !== 'PENDING') ?? usable[0];
}

export default function AdminMovieEditPage() {
  const { slug } = useParams();
  const qc = useQueryClient();

  const movieQ = useQuery({
    queryKey: ['admin-movie', slug],
    queryFn: () => apiGet<{ data: AdminMovie }>(`/admin/movies/${slug}`).then((r) => r.data),
    enabled: Boolean(slug),
  });

  const movie = movieQ.data;

  const [titleEn, setTitleEn] = useState('');
  const [titleKn, setTitleKn] = useState('');
  const [synopsisEn, setSynopsisEn] = useState('');
  const [synopsisKn, setSynopsisKn] = useState('');
  const [posterUrl, setPosterUrl] = useState('');
  const [posters, setPosters] = useState<PosterRow[]>([]);
  const [status, setStatus] = useState<string>('READY');
  const [year, setYear] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [certification, setCertification] = useState('');
  const [runtimeMinutes, setRuntimeMinutes] = useState('');
  const [promoUrls, setPromoUrls] = useState<Record<PromoType, string>>({
    TITLE_ANNOUNCEMENT: '',
    TEASER: '',
    TRAILER: '',
  });
  const [fullMovieUrl, setFullMovieUrl] = useState('');
  const [cast, setCast] = useState<CastRow[]>([]);
  const [crew, setCrew] = useState<CrewRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!movie) return;
    setTitleEn(movie.titleEn ?? '');
    setTitleKn(movie.titleKn ?? '');
    setSynopsisEn(movie.synopsisEn ?? '');
    setSynopsisKn(movie.synopsisKn ?? '');
    setPosterUrl(movie.posterUrl ?? '');
    setPosters(movie.posters ?? []);
    setStatus(movie.status);
    setYear(movie.year != null ? String(movie.year) : '');
    setReleaseDate(toDateInputValue(movie.releaseDate));
    setCertification(movie.certification ?? '');
    setRuntimeMinutes(movie.runtimeMinutes != null ? String(movie.runtimeMinutes) : '');
    setPromoUrls({
      TITLE_ANNOUNCEMENT: promoVideoFor(movie.videos, 'TITLE_ANNOUNCEMENT')?.url ?? '',
      TEASER: promoVideoFor(movie.videos, 'TEASER')?.url ?? '',
      TRAILER: promoVideoFor(movie.videos, 'TRAILER')?.url ?? '',
    });
    const approvedFull =
      movie.videos.find((v) => v.type === 'FULL_MOVIE' && v.reviewStatus === 'APPROVED') ??
      movie.videos.find((v) => v.type === 'FULL_MOVIE' && !v.reviewStatus);
    setFullMovieUrl(approvedFull?.url ?? '');
    setCast(
      movie.cast.map((c, i) => ({
        personId: c.person.id,
        personName: c.person.nameEn,
        profession: 'ACTOR' as const,
        character: c.character ?? '',
        billing: c.billing ?? i,
      })),
    );
    setCrew(
      movie.crew.map((c) => ({
        personId: c.person.id,
        personName: c.person.nameEn,
        role: (CREW_DEPARTMENTS.includes(c.role as (typeof CREW_DEPARTMENTS)[number])
          ? c.role
          : 'OTHER_TECHNICIAN') as (typeof CREW_DEPARTMENTS)[number],
        credit: c.credit ?? '',
      })),
    );
  }, [movie]);

  const fullMovieId = useMemo(
    () => (fullMovieUrl ? youtubeIdFromUrl(fullMovieUrl) : null),
    [fullMovieUrl],
  );

  const pendingFullMovies = useMemo(
    () => (movie?.videos ?? []).filter((v) => v.type === 'FULL_MOVIE' && v.reviewStatus === 'PENDING'),
    [movie],
  );

  const save = useMutation({
    mutationFn: () =>
      apiPatch<{ data: AdminMovie }>(`/admin/movies/${slug}`, {
        titleEn: titleEn.trim(),
        titleKn: titleKn.trim() || null,
        synopsisEn: synopsisEn.trim() || null,
        synopsisKn: synopsisKn.trim() || null,
        posterUrl: posterUrl.trim() || null,
        status,
        year: year ? Number(year) : null,
        releaseDate: releaseDate.trim() || null,
        certification: certification.trim() || null,
        runtimeMinutes: (() => {
          const n = Number(runtimeMinutes);
          return runtimeMinutes.trim() && Number.isFinite(n) && n >= 1 ? n : null;
        })(),
        ...Object.fromEntries(
          PROMO_VIDEOS.map((p) => [p.field, promoUrls[p.type].trim() || null]),
        ),
        fullMovieUrl: fullMovieUrl.trim() || null,
        cast: cast
          .filter((c) => c.personName.trim() || c.personId)
          .map((c, i) => ({
            personId: c.personId,
            personName: c.personName.trim(),
            profession: c.personId ? undefined : c.profession,
            character: c.character.trim() || null,
            billing: i,
          })),
        crew: crew
          .filter((c) => c.personName.trim() || c.personId)
          .map((c) => ({
            personId: c.personId,
            personName: c.personName.trim(),
            role: c.role,
            credit: c.credit.trim() || null,
          })),
      }),
    onSuccess: (res) => {
      setMessage('Saved.');
      void qc.setQueryData(['admin-movie', slug], res.data);
      void qc.invalidateQueries({ queryKey: ['movie', slug] });
      void qc.invalidateQueries({ queryKey: ['movies'] });
      void qc.invalidateQueries({ queryKey: ['admin-person-suggest'] });
    },
    onError: (err) => {
      setMessage(err instanceof ApiClientError ? err.message : 'Save failed');
    },
  });

  const uploadPosters = useMutation({
    mutationFn: (files: FileList | File[]) => {
      const form = new FormData();
      const list = Array.from(files);
      for (const file of list) form.append('posters', file);
      return apiPostForm<{
        data: { posterUrl?: string | null; posters: PosterRow[] };
      }>(`/admin/movies/${slug}/posters`, form);
    },
    onSuccess: (res) => {
      setPosters(res.data.posters);
      setPosterUrl(res.data.posterUrl ?? res.data.posters.find((p) => p.isPrimary)?.url ?? '');
      setMessage('Posters uploaded.');
      void qc.invalidateQueries({ queryKey: ['admin-movie', slug] });
      void qc.invalidateQueries({ queryKey: ['movie', slug] });
      void qc.invalidateQueries({ queryKey: ['movies'] });
    },
    onError: (err) => {
      setMessage(err instanceof ApiClientError ? err.message : 'Poster upload failed');
    },
  });

  const reviewFullMovie = useMutation({
    mutationFn: ({ videoId, action }: { videoId: string; action: 'approve' | 'reject' }) =>
      apiPost<{ data: { videos: AdminMovie['videos'] } }>(
        `/admin/movies/${slug}/full-movie/${videoId}/${action}`,
      ),
    onSuccess: (res) => {
      setMessage('Full movie candidate updated.');
      void qc.setQueryData(['admin-movie', slug], (prev: AdminMovie | undefined) =>
        prev ? { ...prev, videos: res.data.videos } : prev,
      );
      void qc.invalidateQueries({ queryKey: ['admin-movie', slug] });
      void qc.invalidateQueries({ queryKey: ['movie', slug] });
    },
    onError: (err) => {
      setMessage(err instanceof ApiClientError ? err.message : 'Review failed');
    },
  });

  const setPrimaryPoster = useMutation({
    mutationFn: (posterId: string) =>
      apiPatch<{ data: { posters: PosterRow[]; posterUrl?: string | null } }>(
        `/admin/movies/${slug}/posters/${posterId}`,
        { isPrimary: true },
      ),
    onSuccess: (res) => {
      setPosters(res.data.posters);
      setPosterUrl(res.data.posterUrl ?? '');
      setMessage('Primary poster updated.');
      void qc.invalidateQueries({ queryKey: ['admin-movie', slug] });
      void qc.invalidateQueries({ queryKey: ['movies'] });
    },
  });

  const removePoster = useMutation({
    mutationFn: (posterId: string) =>
      apiDelete<{ data: { posters: PosterRow[]; posterUrl?: string | null } }>(
        `/admin/movies/${slug}/posters/${posterId}`,
      ),
    onSuccess: (res) => {
      setPosters(res.data.posters);
      setPosterUrl(res.data.posterUrl ?? '');
      setMessage('Poster removed.');
      void qc.invalidateQueries({ queryKey: ['admin-movie', slug] });
      void qc.invalidateQueries({ queryKey: ['movies'] });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    save.mutate();
  }

  if (movieQ.isLoading) {
    return (
      <div className={`${container} py-10`}>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-8 h-96 w-full" />
      </div>
    );
  }

  if (movieQ.isError || !movie) {
    return (
      <EmptyState
        title="Movie not found"
        actionLabel="Back to admin movies"
        onAction={() => {
          window.location.href = '/admin';
        }}
      />
    );
  }

  return (
    <>
      <Seo title={`Edit ${movie.titleEn} | Admin`} path={`/admin/movies/${movie.slug}`} />
      <div className={`${container} py-10`}>
        <p className="font-kannada text-sm text-accent">ಚಿತ್ರಪಟ · Admin</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold">{movie.titleEn}</h1>
            <p className="mt-1 text-sm text-muted">Update overview, poster, videos, cast and crew departments.</p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <Link to="/admin" className="text-accent hover:underline">
              ← Catalogue
            </Link>
            <Link to={`/movies/${movie.slug}`} className="text-muted hover:text-accent">
              View public page
            </Link>
          </div>
        </div>

        <form onSubmit={onSubmit} className="mt-10 grid gap-8 lg:grid-cols-[280px_1fr] lg:gap-10">
          <aside className="mx-auto w-full max-w-xs space-y-4 lg:mx-0 lg:max-w-none">
            <div className="aspect-2/3 max-h-72 overflow-hidden rounded-xl bg-surface-2 ring-1 ring-border/50 sm:max-h-none">
              {posterUrl ? (
                <img src={posterUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-muted">No primary poster</div>
              )}
            </div>
            <p className="text-xs text-muted">Primary poster (used on catalogue & public pages)</p>

            <div>
              <p className={labelClass}>All posters</p>
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {posters.map((p) => (
                  <li key={p.id} className="group relative overflow-hidden rounded-lg ring-1 ring-border/60">
                    <img src={p.url} alt="" className="aspect-2/3 w-full object-cover" />
                    {p.isPrimary ? (
                      <span className="absolute top-1 left-1 rounded bg-accent px-1.5 py-0.5 text-[9px] font-semibold text-[#14241c]">
                        Primary
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
                        onClick={() => setPrimaryPoster.mutate(p.id)}
                      >
                        Set primary
                      </button>
                    )}
                    <button
                      type="button"
                      className="absolute top-1 right-1 rounded bg-black/70 p-1.5 text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
                      aria-label="Remove poster"
                      onClick={() => removePoster.mutate(p.id)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
              {posters.length === 0 ? <p className="mt-2 text-xs text-muted">No posters yet.</p> : null}
            </div>

            <label className={labelClass}>
              Upload posters (multiple)
              <input
                type="file"
                accept="image/*"
                multiple
                className={`${fieldClass} file:mr-2 file:rounded-lg file:border-0 file:bg-surface-2 file:px-2 file:py-1 file:text-xs`}
                onChange={(e) => {
                  const files = e.target.files;
                  if (!files?.length) return;
                  // FileList is live — copy before clearing the input
                  const snapshot = Array.from(files);
                  e.currentTarget.value = '';
                  uploadPosters.mutate(snapshot);
                }}
              />
            </label>
            {uploadPosters.isPending ? <p className="text-xs text-muted">Uploading…</p> : null}
          </aside>

          <div className="space-y-10">
            <section className="space-y-4 border-b border-border/60 pb-10">
              <h2 className="font-display text-xl font-semibold">Basics</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>Title (English)</span>
                  <input required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className={fieldClass} />
                </label>
                <label>
                  <span className={labelClass}>Title (Kannada)</span>
                  <input value={titleKn} onChange={(e) => setTitleKn(e.target.value)} className={fieldClass} />
                </label>
                <label>
                  <span className={labelClass}>Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>
                    {(STATUSES as readonly string[]).includes(status)
                      ? STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s.replaceAll('_', ' ')}
                          </option>
                        ))
                      : [
                          <option key={status} value={status}>
                            {status.replaceAll('_', ' ')} (current)
                          </option>,
                          ...STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s.replaceAll('_', ' ')}
                            </option>
                          )),
                        ]}
                  </select>
                </label>
                <label>
                  <span className={labelClass}>Year</span>
                  <input type="number" value={year} onChange={(e) => setYear(e.target.value)} className={fieldClass} />
                </label>
                <label>
                  <span className={labelClass}>Release date</span>
                  <input
                    type="date"
                    value={releaseDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setReleaseDate(next);
                      if (next && !year.trim()) {
                        setYear(next.slice(0, 4));
                      }
                    }}
                    className={fieldClass}
                  />
                </label>
                <label>
                  <span className={labelClass}>Certification</span>
                  <input value={certification} onChange={(e) => setCertification(e.target.value)} className={fieldClass} />
                </label>
                <label>
                  <span className={labelClass}>Runtime (minutes)</span>
                  <input
                    type="number"
                    value={runtimeMinutes}
                    onChange={(e) => setRuntimeMinutes(e.target.value)}
                    className={fieldClass}
                  />
                </label>
              </div>
            </section>

            <section className="space-y-4 border-b border-border/60 pb-10">
              <h2 className="font-display text-xl font-semibold">Overview</h2>
              <label>
                <span className={labelClass}>Synopsis (English)</span>
                <textarea
                  rows={6}
                  value={synopsisEn}
                  onChange={(e) => setSynopsisEn(e.target.value)}
                  className={fieldClass}
                />
              </label>
              <label>
                <span className={labelClass}>Synopsis (Kannada)</span>
                <textarea
                  rows={5}
                  value={synopsisKn}
                  onChange={(e) => setSynopsisKn(e.target.value)}
                  className={fieldClass}
                />
              </label>
            </section>

            <section className="space-y-4 border-b border-border/60 pb-10">
              <h2 className="font-display text-xl font-semibold">Videos</h2>
              <p className="text-sm text-muted">
                Add YouTube links for the videos this film has. Visitors see every one you add, with the
                trailer first. Leave a field blank and save to remove that video.
              </p>
              <div className="space-y-5">
                {PROMO_VIDEOS.map((p) => {
                  const url = promoUrls[p.type];
                  const videoId = url.trim() ? youtubeIdFromUrl(url.trim()) : null;
                  const saved = movie ? promoVideoFor(movie.videos, p.type) : undefined;
                  const pending = saved?.reviewStatus === 'PENDING' && saved.url === url;
                  return (
                    <div key={p.type} className="grid gap-3 sm:grid-cols-[1fr_14rem] sm:items-start">
                      <div className="space-y-2">
                        <label className="block">
                          <span className={labelClass}>{p.label} URL</span>
                          <input
                            inputMode="url"
                            value={url}
                            onChange={(e) =>
                              setPromoUrls((prev) => ({ ...prev, [p.type]: e.target.value }))
                            }
                            placeholder="https://www.youtube.com/watch?v=…"
                            className={fieldClass}
                          />
                        </label>
                        {pending ? (
                          <p className="text-xs text-amber-300">
                            Waiting for approval. Saving this page will publish it.
                          </p>
                        ) : null}
                        {url.trim() && !videoId ? (
                          <p className="text-xs text-red-400">Enter a valid YouTube link.</p>
                        ) : null}
                      </div>
                      {videoId ? (
                        <div className="aspect-video overflow-hidden rounded-xl bg-black ring-1 ring-border/50">
                          <iframe
                            title={`${p.label} preview`}
                            src={`https://www.youtube.com/embed/${videoId}`}
                            className="h-full w-full border-0"
                            loading="lazy"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-4 border-b border-border/60 pb-10">
              <h2 className="font-display text-xl font-semibold">Full movie</h2>
              <p className="text-sm text-muted">
                Paste an approved full-movie YouTube link, or approve a pending candidate from Intelligence
                scrape (scroll here after a non-Preview Run). Leave blank and save to clear the public Watch
                control. Trailer stays separate.
              </p>
              <label>
                <span className={labelClass}>YouTube URL (approved / public)</span>
                <input
                  value={fullMovieUrl}
                  onChange={(e) => setFullMovieUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=…"
                  className={fieldClass}
                />
              </label>
              {fullMovieId ? (
                <div className="aspect-video overflow-hidden rounded-xl bg-black ring-1 ring-border/50">
                  <iframe
                    title="Full movie preview"
                    src={`https://www.youtube.com/embed/${fullMovieId}`}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : null}

              <div className="space-y-3 rounded-xl border border-border/60 bg-surface/30 p-4">
                <h3 className="text-sm font-semibold text-text">Pending discovery candidates</h3>
                {pendingFullMovies.length === 0 ? (
                  <p className="text-sm text-muted">
                    No pending YouTube URLs for this film. In Agentic → YouTube Scraper (local only), set the
                    year, leave Preview unchecked, click Run, then refresh this page. Approve appears here
                    after a PENDING candidate is written.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {pendingFullMovies.map((v) => (
                      <li key={v.id} className="rounded-xl border border-border/60 bg-bg p-3 text-sm">
                        <p className="font-medium text-text">{v.titleEn || 'Untitled candidate'}</p>
                        <p className="mt-1 break-all text-xs text-muted">
                          {v.channelTitle ? `${v.channelTitle} · ` : ''}
                          {v.durationSeconds != null
                            ? `${Math.round(v.durationSeconds / 60)} min · `
                            : ''}
                        </p>
                        <a
                          href={v.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 block break-all text-xs text-accent hover:underline"
                        >
                          {v.url}
                        </a>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={btnPrimary}
                            disabled={reviewFullMovie.isPending}
                            onClick={() =>
                              reviewFullMovie.mutate({ videoId: v.id, action: 'approve' })
                            }
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className={btnGhost}
                            disabled={reviewFullMovie.isPending}
                            onClick={() =>
                              reviewFullMovie.mutate({ videoId: v.id, action: 'reject' })
                            }
                          >
                            Reject
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section className="space-y-4 border-b border-border/60 pb-10">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold">Cast</h2>
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() =>
                    setCast((rows) => [
                      ...rows,
                      { personName: '', profession: 'ACTOR', character: '', billing: rows.length },
                    ])
                  }
                >
                  <span className="inline-flex items-center gap-1">
                    <Plus className="h-3.5 w-3.5" /> Add cast
                  </span>
                </button>
              </div>
              <ul className="space-y-3">
                {cast.length === 0 ? <li className="text-sm text-muted">No cast yet.</li> : null}
                {cast.map((row, idx) => (
                  <li key={`cast-${idx}`} className="grid gap-2 rounded-xl border border-border/60 p-3 sm:grid-cols-[1fr_1fr_auto]">
                    <div>
                      <span className={labelClass}>Person</span>
                      <PersonAutocomplete
                        value={row.personName}
                        personId={row.personId}
                        onType={(v) =>
                          setCast((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, personName: v, personId: undefined } : r)),
                          )
                        }
                        onSelect={(p) =>
                          setCast((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, personName: p.nameEn, personId: p.id } : r)),
                          )
                        }
                        className={fieldClass}
                        placeholder="Search or type a new name"
                      />
                      {!row.personId && row.personName.trim() ? (
                        <select
                          value={row.profession}
                          onChange={(e) => {
                            const v = e.target.value as CastRow['profession'];
                            setCast((rows) => rows.map((r, i) => (i === idx ? { ...r, profession: v } : r)));
                          }}
                          aria-label="Profession for new person"
                          className={`${fieldClass} mt-2 py-1.5 text-xs`}
                        >
                          <option value="ACTOR">Actor</option>
                          <option value="ACTRESS">Actress</option>
                        </select>
                      ) : null}
                    </div>
                    <label>
                      <span className={labelClass}>Character</span>
                      <input
                        value={row.character}
                        onChange={(e) => {
                          const v = e.target.value;
                          setCast((rows) => rows.map((r, i) => (i === idx ? { ...r, character: v } : r)));
                        }}
                        className={fieldClass}
                      />
                    </label>
                    <div className="flex gap-2 self-end">
                      <button
                        type="button"
                        className={btnGhost}
                        aria-label="Add cast below"
                        title="Add cast below"
                        onClick={() =>
                          setCast((rows) => [
                            ...rows.slice(0, idx + 1),
                            { personName: '', profession: 'ACTOR', character: '', billing: idx + 1 },
                            ...rows.slice(idx + 1).map((r) => ({ ...r, billing: r.billing + 1 })),
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={btnGhost}
                        aria-label="Remove cast"
                        title="Remove cast"
                        onClick={() => setCast((rows) => rows.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold">Crew & departments</h2>
                <button
                  type="button"
                  className={btnGhost}
                  onClick={() =>
                    setCrew((rows) => [
                      ...rows,
                      { personName: '', role: 'DIRECTOR', credit: '' },
                    ])
                  }
                >
                  <span className="inline-flex items-center gap-1">
                    <Plus className="h-3.5 w-3.5" /> Add crew
                  </span>
                </button>
              </div>
              <ul className="space-y-3">
                {crew.length === 0 ? <li className="text-sm text-muted">No crew yet.</li> : null}
                {crew.map((row, idx) => (
                  <li
                    key={`crew-${idx}`}
                    className="grid gap-2 rounded-xl border border-border/60 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
                  >
                    <div>
                      <span className={labelClass}>Person</span>
                      <PersonAutocomplete
                        value={row.personName}
                        personId={row.personId}
                        onType={(v) =>
                          setCrew((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, personName: v, personId: undefined } : r)),
                          )
                        }
                        onSelect={(p) =>
                          setCrew((rows) =>
                            rows.map((r, i) => (i === idx ? { ...r, personName: p.nameEn, personId: p.id } : r)),
                          )
                        }
                        className={fieldClass}
                        placeholder="Search or type a new name"
                      />
                    </div>
                    <label>
                      <span className={labelClass}>Department</span>
                      <select
                        value={row.role}
                        onChange={(e) => {
                          const v = e.target.value as (typeof CREW_DEPARTMENTS)[number];
                          setCrew((rows) => rows.map((r, i) => (i === idx ? { ...r, role: v } : r)));
                        }}
                        className={fieldClass}
                      >
                        {CREW_DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d.replaceAll('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span className={labelClass}>Credit note</span>
                      <input
                        value={row.credit}
                        onChange={(e) => {
                          const v = e.target.value;
                          setCrew((rows) => rows.map((r, i) => (i === idx ? { ...r, credit: v } : r)));
                        }}
                        className={fieldClass}
                      />
                    </label>
                    <div className="flex gap-2 self-end">
                      <button
                        type="button"
                        className={btnGhost}
                        aria-label="Add crew below"
                        title="Add crew below"
                        onClick={() =>
                          setCrew((rows) => [
                            ...rows.slice(0, idx + 1),
                            { personName: '', role: row.role, credit: '' },
                            ...rows.slice(idx + 1),
                          ])
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={btnGhost}
                        aria-label="Remove crew"
                        title="Remove crew"
                        onClick={() => setCrew((rows) => rows.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-6">
              <button type="submit" className={btnPrimary} disabled={save.isPending}>
                {save.isPending ? 'Saving…' : 'Save changes'}
              </button>
              {message ? <p className="text-sm text-muted">{message}</p> : null}
            </div>
          </div>
        </form>
      </div>
    </>
  );
}
