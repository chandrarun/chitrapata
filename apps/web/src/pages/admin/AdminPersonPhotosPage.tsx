import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import { container } from '../../lib/layout.ts';
import { cn } from '../../lib/cn.ts';
import { apiDelete, apiGet, apiPatch, apiPost, apiPostForm, ApiClientError } from '../../api/client.ts';

type PhotoImage = {
  id: string;
  src: string;
  captionEn?: string | null;
  sortOrder?: number;
};

type MovieBrief = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  year?: number | null;
  posterUrl?: string | null;
  status?: string;
};

type CastCredit = {
  id: string;
  character?: string | null;
  billing: number;
  movie: MovieBrief;
};

type CrewCredit = {
  id: string;
  role: string;
  credit?: string | null;
  movie: MovieBrief;
};

type AdminPersonDetail = {
  id: string;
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
  galleryImages?: { image: PhotoImage }[];
  castCredits?: CastCredit[];
  crewCredits?: CrewCredit[];
  _count?: { castCredits: number; crewCredits: number; galleryImages: number };
};

type MovieOption = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  year?: number | null;
  posterUrl?: string | null;
};

const CREW_ROLES = [
  'DIRECTOR',
  'WRITER',
  'PRODUCER',
  'CINEMATOGRAPHER',
  'EDITOR',
  'MUSIC_DIRECTOR',
  'SOUND_DESIGNER',
  'PRODUCTION_DESIGNER',
  'COSTUME_DESIGNER',
  'MAKEUP_ARTIST',
  'VFX',
  'STUNT_COORDINATOR',
  'CHOREOGRAPHER',
  'OTHER_TECHNICIAN',
] as const;

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent';
const labelClass = 'block text-xs font-medium uppercase tracking-wider text-muted';

type Tab = 'profile' | 'photos' | 'filmography';

export default function AdminPersonPhotosPage() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const qc = useQueryClient();
  const tabParam = searchParams.get('tab');
  const initialTab: Tab =
    tabParam === 'filmography' ? 'filmography' : tabParam === 'photos' ? 'photos' : 'profile';
  const [tab, setTab] = useState<Tab>(initialTab);
  const [message, setMessage] = useState<string | null>(null);
  const [setAsPortrait, setSetAsPortrait] = useState(false);

  const [nameKn, setNameKn] = useState('');
  const [bioEn, setBioEn] = useState('');
  const [bioKn, setBioKn] = useState('');
  const [wikipediaUrl, setWikipediaUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [twitterUrl, setTwitterUrl] = useState('');
  const [imdbUrl, setImdbUrl] = useState('');

  const [movieQuery, setMovieQuery] = useState('');
  const [debouncedMovieQ, setDebouncedMovieQ] = useState('');
  const [selectedMovie, setSelectedMovie] = useState<MovieOption | null>(null);
  const [character, setCharacter] = useState('');
  const [creditKind, setCreditKind] = useState<'cast' | 'crew'>('cast');
  const [crewRole, setCrewRole] = useState<(typeof CREW_ROLES)[number]>('DIRECTOR');
  const [crewCredit, setCrewCredit] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedMovieQ(movieQuery.trim()), 250);
    return () => window.clearTimeout(t);
  }, [movieQuery]);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'filmography') next.set('tab', 'filmography');
    else if (tab === 'photos') next.set('tab', 'photos');
    else next.delete('tab');
    setSearchParams(next, { replace: true });
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const personQ = useQuery({
    queryKey: ['admin-person', slug],
    queryFn: () => apiGet<{ data: AdminPersonDetail }>(`/admin/people/${slug}`).then((r) => r.data),
    enabled: Boolean(slug),
  });

  const movieSearch = useQuery({
    queryKey: ['admin-movies-search', debouncedMovieQ],
    queryFn: () =>
      apiGet<{ data: MovieOption[] }>(
        `/admin/movies?pageSize=12${debouncedMovieQ ? `&q=${encodeURIComponent(debouncedMovieQ)}` : ''}`,
      ).then((r) => r.data),
    enabled: tab === 'filmography' && debouncedMovieQ.length >= 1,
  });

  const person = personQ.data;
  const photos = (person?.galleryImages ?? []).map((g) => g.image);
  const cast = person?.castCredits ?? [];
  const crew = person?.crewCredits ?? [];

  useEffect(() => {
    if (!person) return;
    setNameKn(person.nameKn ?? '');
    setBioEn(person.bioEn ?? '');
    setBioKn(person.bioKn ?? '');
    setWikipediaUrl(person.wikipediaUrl ?? '');
    setInstagramUrl(person.instagramUrl ?? '');
    setTwitterUrl(person.twitterUrl ?? '');
    setImdbUrl(person.imdbUrl ?? '');
  }, [person?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyPerson = (data: AdminPersonDetail, msg: string) => {
    void qc.setQueryData(['admin-person', slug], data);
    void qc.invalidateQueries({ queryKey: ['admin-people'] });
    void qc.invalidateQueries({ queryKey: ['person', slug] });
    setMessage(msg);
  };

  const saveProfile = useMutation({
    mutationFn: () =>
      apiPatch<{ data: AdminPersonDetail }>(`/admin/people/${slug}`, {
        nameKn: nameKn.trim() || null,
        bioEn: bioEn.trim() || null,
        bioKn: bioKn.trim() || null,
        wikipediaUrl: wikipediaUrl.trim() || null,
        instagramUrl: instagramUrl.trim() || null,
        twitterUrl: twitterUrl.trim() || null,
        imdbUrl: imdbUrl.trim() || null,
      }),
    onSuccess: (res) => {
      applyPerson(res.data, 'Profile links saved.');
      setNameKn(res.data.nameKn ?? '');
      setBioEn(res.data.bioEn ?? '');
      setBioKn(res.data.bioKn ?? '');
      setWikipediaUrl(res.data.wikipediaUrl ?? '');
      setInstagramUrl(res.data.instagramUrl ?? '');
      setTwitterUrl(res.data.twitterUrl ?? '');
      setImdbUrl(res.data.imdbUrl ?? '');
    },
    onError: (err) => setMessage(err instanceof ApiClientError ? err.message : 'Could not save profile'),
  });

  const upload = useMutation({
    mutationFn: (files: File[]) => {
      const form = new FormData();
      for (const file of files) form.append('photos', file);
      if (setAsPortrait) form.append('setPortrait', 'true');
      return apiPostForm<{ data: AdminPersonDetail }>(`/admin/people/${slug}/photos`, form);
    },
    onSuccess: (res) => applyPerson(res.data, `Uploaded. ${res.data.galleryImages?.length ?? 0} photo(s).`),
    onError: (err) => setMessage(err instanceof ApiClientError ? err.message : 'Upload failed'),
  });

  const setPortrait = useMutation({
    mutationFn: (imageId: string) =>
      apiPost<{ data: AdminPersonDetail }>(`/admin/people/${slug}/photos/${imageId}/portrait`, {}),
    onSuccess: (res) => applyPerson(res.data, 'Portrait updated.'),
  });

  const removePhoto = useMutation({
    mutationFn: (imageId: string) =>
      apiDelete<{ data: AdminPersonDetail }>(`/admin/people/${slug}/photos/${imageId}`),
    onSuccess: (res) => applyPerson(res.data, 'Photo removed.'),
  });

  const addFilm = useMutation({
    mutationFn: () => {
      if (!selectedMovie) throw new Error('Pick a movie');
      return apiPost<{ data: AdminPersonDetail }>(`/admin/people/${slug}/filmography`, {
        movieId: selectedMovie.id,
        kind: creditKind,
        character: creditKind === 'cast' ? character.trim() || null : undefined,
        role: creditKind === 'crew' ? crewRole : undefined,
        credit: creditKind === 'crew' ? crewCredit.trim() || null : undefined,
      });
    },
    onSuccess: (res) => {
      applyPerson(
        res.data,
        creditKind === 'cast'
          ? `Added cast credit · ${res.data.castCredits?.length ?? 0} films`
          : `Added crew credit · ${res.data.crewCredits?.length ?? 0} credits`,
      );
      setSelectedMovie(null);
      setMovieQuery('');
      setCharacter('');
      setCrewCredit('');
    },
    onError: (err) => setMessage(err instanceof ApiClientError ? err.message : 'Could not add film'),
  });

  const updateCast = useMutation({
    mutationFn: (opts: { id: string; character: string }) =>
      apiPatch<{ data: AdminPersonDetail }>(`/admin/people/${slug}/filmography/${opts.id}`, {
        kind: 'cast',
        character: opts.character.trim() || null,
      }),
    onSuccess: (res) => applyPerson(res.data, 'Cast credit updated.'),
  });

  const removeCredit = useMutation({
    mutationFn: (opts: { id: string; kind: 'cast' | 'crew' }) =>
      apiDelete<{ data: AdminPersonDetail }>(
        `/admin/people/${slug}/filmography/${opts.id}?kind=${opts.kind}`,
      ),
    onSuccess: (res) => applyPerson(res.data, 'Credit removed.'),
  });

  if (personQ.isLoading) {
    return (
      <div className={`${container} py-10`}>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (personQ.isError || !person) {
    return (
      <EmptyState
        title="Person not found"
        actionLabel="Back to gallery"
        onAction={() => {
          window.location.href = '/admin/gallery';
        }}
      />
    );
  }

  return (
    <>
      <Seo title={`${person.nameEn} | Admin`} path={`/admin/gallery/${person.slug}`} />
      <div className={`${container} py-10`}>
        <p className="font-kannada text-sm text-accent">ಚಿತ್ರಪಟ · Admin · Gallery</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-kannada text-3xl font-semibold sm:text-4xl">{person.nameEn}</h1>
            <p className="mt-2 text-sm text-muted">
              {person.roles?.map((r) => r.profession.replaceAll('_', ' ')).join(' · ') || 'Person'}
              {' · '}
              {(person._count?.galleryImages ?? photos.length).toLocaleString()} photos
              {' · '}
              {(person._count?.castCredits ?? cast.length).toLocaleString()} films
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link to="/admin/gallery" className="text-accent hover:underline">
              ← All people
            </Link>
            <Link to={`/people/${person.slug}`} className="text-muted hover:text-accent">
              View public profile
            </Link>
          </div>
        </div>

        <div className="mt-8 border-b border-border">
          <nav className="flex gap-4 overflow-x-auto scrollbar-hide sm:gap-6" aria-label="Admin person sections">
            {(
              [
                ['profile', 'Profile', null],
                ['photos', 'Photos', photos.length],
                ['filmography', 'Filmography', cast.length + crew.length],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  'shrink-0 border-b-2 pb-3 text-sm font-medium transition whitespace-nowrap',
                  tab === id
                    ? 'border-accent text-text'
                    : 'border-transparent text-muted hover:text-text',
                )}
              >
                {label}
                {count != null ? <span className="ml-2 tabular-nums text-muted">{count}</span> : null}
              </button>
            ))}
          </nav>
        </div>

        {message ? <p className="mt-4 text-sm text-accent">{message}</p> : null}

        {tab === 'profile' ? (
          <form
            className="mt-8 max-w-2xl space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              saveProfile.mutate();
            }}
          >
            <div>
              <h2 className="text-lg font-semibold">Profile links</h2>
              <p className="mt-1 text-sm text-muted">
                Public deep links shown on the person page. Clear a field and save to remove it.
              </p>
            </div>

            <label className={labelClass}>
              Wikipedia
              <input
                type="url"
                value={wikipediaUrl}
                onChange={(e) => setWikipediaUrl(e.target.value)}
                placeholder="https://en.wikipedia.org/wiki/…"
                className={fieldClass}
              />
            </label>

            <label className={labelClass}>
              Instagram
              <input
                type="url"
                value={instagramUrl}
                onChange={(e) => setInstagramUrl(e.target.value)}
                placeholder="https://www.instagram.com/…"
                className={fieldClass}
              />
            </label>

            <label className={labelClass}>
              X / Twitter
              <input
                type="url"
                value={twitterUrl}
                onChange={(e) => setTwitterUrl(e.target.value)}
                placeholder="https://x.com/…"
                className={fieldClass}
              />
            </label>

            <label className={labelClass}>
              IMDb
              <input
                type="url"
                value={imdbUrl}
                onChange={(e) => setImdbUrl(e.target.value)}
                placeholder="https://www.imdb.com/name/…"
                className={fieldClass}
              />
            </label>

            <div className="border-t border-border pt-6">
              <h2 className="text-lg font-semibold">Bio</h2>
              <p className="mt-1 text-sm text-muted">Optional Kannada name and short bio text.</p>
            </div>

            <label className={labelClass}>
              Name (Kannada)
              <input
                type="text"
                value={nameKn}
                onChange={(e) => setNameKn(e.target.value)}
                className={fieldClass}
              />
            </label>

            <label className={labelClass}>
              Bio (English)
              <textarea
                value={bioEn}
                onChange={(e) => setBioEn(e.target.value)}
                rows={5}
                className={fieldClass}
              />
            </label>

            <label className={labelClass}>
              Bio (Kannada)
              <textarea
                value={bioKn}
                onChange={(e) => setBioKn(e.target.value)}
                rows={5}
                className={fieldClass}
              />
            </label>

            <button
              type="submit"
              disabled={saveProfile.isPending}
              className="rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-60"
            >
              {saveProfile.isPending ? 'Saving…' : 'Save profile'}
            </button>
          </form>
        ) : null}

        {tab === 'photos' ? (
          <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr] lg:gap-10">
            <aside className="mx-auto w-full max-w-[200px] space-y-4 lg:mx-0 lg:max-w-none">
              <div className="aspect-3/4 max-h-64 overflow-hidden rounded-xl bg-surface-2 ring-1 ring-border/50 sm:max-h-none">
                {person.portraitUrl ? (
                  <img src={person.portraitUrl} alt="" className="h-full w-full object-cover object-top" />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted">No portrait</div>
                )}
              </div>
              <p className="text-xs text-muted">Portrait shown on public profile header</p>

              <label className={labelClass}>
                Upload photos
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className={`${fieldClass} file:mr-2 file:rounded-lg file:border-0 file:bg-surface-2 file:px-2 file:py-1 file:text-xs`}
                  onChange={(e) => {
                    const files = e.target.files;
                    if (!files?.length) return;
                    const snapshot = Array.from(files);
                    e.currentTarget.value = '';
                    upload.mutate(snapshot);
                  }}
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={setAsPortrait}
                  onChange={(e) => setSetAsPortrait(e.target.checked)}
                  className="accent-accent"
                />
                Set first upload as portrait
              </label>
              {upload.isPending ? <p className="text-xs text-muted">Uploading…</p> : null}
            </aside>

            <section>
              <h2 className="font-display text-lg font-semibold">Photos ({photos.length})</h2>
              <p className="mt-1 text-sm text-muted">Shown under Photos on the public profile.</p>
              {photos.length === 0 ? (
                <p className="mt-8 text-sm text-muted">No photos yet — upload above.</p>
              ) : (
                <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {photos.map((img) => {
                    const isPortrait = person.portraitUrl === img.src;
                    return (
                      <li key={img.id} className="group relative overflow-hidden rounded-xl ring-1 ring-border/60">
                        <img src={img.src} alt="" className="aspect-3/4 w-full object-cover object-top" />
                        {isPortrait ? (
                          <span className="absolute top-1 left-1 rounded bg-accent px-1.5 py-0.5 text-[9px] font-semibold text-[#14241c]">
                            Portrait
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
                            onClick={() => setPortrait.mutate(img.id)}
                          >
                            Set portrait
                          </button>
                        )}
                        <button
                          type="button"
                          className="absolute top-1 right-1 rounded bg-black/70 p-1.5 text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
                          aria-label="Remove photo"
                          onClick={() => removePhoto.mutate(img.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <div className="mt-8 space-y-10">
            <section className="rounded-xl border border-border bg-surface p-5">
              <h2 className="font-display text-lg font-semibold">Add film credit</h2>
              <p className="mt-1 text-sm text-muted">Search the catalogue and attach this person as cast or crew.</p>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCreditKind('cast')}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs',
                    creditKind === 'cast'
                      ? 'border-accent bg-accent font-semibold text-[#14241c]'
                      : 'border-border text-muted',
                  )}
                >
                  Cast
                </button>
                <button
                  type="button"
                  onClick={() => setCreditKind('crew')}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs',
                    creditKind === 'crew'
                      ? 'border-accent bg-accent font-semibold text-[#14241c]'
                      : 'border-border text-muted',
                  )}
                >
                  Crew
                </button>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr_auto]">
                <label>
                  <span className={labelClass}>Movie</span>
                  <input
                    value={selectedMovie ? `${selectedMovie.titleEn}${selectedMovie.year ? ` (${selectedMovie.year})` : ''}` : movieQuery}
                    onChange={(e) => {
                      setSelectedMovie(null);
                      setMovieQuery(e.target.value);
                    }}
                    placeholder="Search title…"
                    className={fieldClass}
                  />
                  {!selectedMovie && debouncedMovieQ && (movieSearch.data?.length ?? 0) > 0 ? (
                    <ul className="mt-1 max-h-48 overflow-auto rounded-xl border border-border bg-surface">
                      {movieSearch.data!.map((m) => (
                        <li key={m.id}>
                          <button
                            type="button"
                            className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-2"
                            onClick={() => {
                              setSelectedMovie(m);
                              setMovieQuery('');
                            }}
                          >
                            <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-surface-2">
                              {m.posterUrl ? (
                                <img src={m.posterUrl} alt="" className="h-full w-full object-cover" />
                              ) : null}
                            </div>
                            <span>
                              {m.titleEn}
                              {m.year ? ` · ${m.year}` : ''}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </label>

                {creditKind === 'cast' ? (
                  <label>
                    <span className={labelClass}>Character</span>
                    <input
                      value={character}
                      onChange={(e) => setCharacter(e.target.value)}
                      placeholder="Role name (optional)"
                      className={fieldClass}
                    />
                  </label>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label>
                      <span className={labelClass}>Department</span>
                      <select
                        value={crewRole}
                        onChange={(e) => setCrewRole(e.target.value as (typeof CREW_ROLES)[number])}
                        className={fieldClass}
                      >
                        {CREW_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r.replaceAll('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span className={labelClass}>Credit label</span>
                      <input
                        value={crewCredit}
                        onChange={(e) => setCrewCredit(e.target.value)}
                        placeholder="e.g. Director of Photography"
                        className={fieldClass}
                      />
                    </label>
                  </div>
                )}

                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={!selectedMovie || addFilm.isPending}
                    onClick={() => addFilm.mutate()}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    {addFilm.isPending ? 'Adding…' : 'Add'}
                  </button>
                </div>
              </div>
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold">Cast ({cast.length})</h2>
              {cast.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No cast credits yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
                  {cast.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 p-3 sm:gap-4">
                      <Link to={`/admin/movies/${c.movie.slug}`} className="h-16 w-11 shrink-0 overflow-hidden rounded-md bg-surface-2">
                        {c.movie.posterUrl ? (
                          <img src={c.movie.posterUrl} alt="" className="h-full w-full object-cover" />
                        ) : null}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link to={`/admin/movies/${c.movie.slug}`} className="font-medium hover:text-accent">
                          {c.movie.titleEn}
                        </Link>
                        <p className="text-xs text-muted">
                          {[c.movie.year, c.movie.status?.replaceAll('_', ' ')].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <label className="w-full sm:w-56">
                        <span className="sr-only">Character</span>
                        <input
                          defaultValue={c.character ?? ''}
                          placeholder="Character"
                          className="w-full rounded-lg border border-border bg-canvas px-2.5 py-2 text-sm outline-none focus:border-accent"
                          onBlur={(e) => {
                            const next = e.target.value;
                            if ((c.character ?? '') === next) return;
                            updateCast.mutate({ id: c.id, character: next });
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="rounded-lg border border-border p-2 text-muted hover:border-red-500/50 hover:text-red-600"
                        aria-label="Remove cast credit"
                        onClick={() => removeCredit.mutate({ id: c.id, kind: 'cast' })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="font-display text-lg font-semibold">Crew ({crew.length})</h2>
              {crew.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No crew credits yet.</p>
              ) : (
                <ul className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
                  {crew.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 p-3 sm:gap-4">
                      <Link to={`/admin/movies/${c.movie.slug}`} className="h-16 w-11 shrink-0 overflow-hidden rounded-md bg-surface-2">
                        {c.movie.posterUrl ? (
                          <img src={c.movie.posterUrl} alt="" className="h-full w-full object-cover" />
                        ) : null}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link to={`/admin/movies/${c.movie.slug}`} className="font-medium hover:text-accent">
                          {c.movie.titleEn}
                        </Link>
                        <p className="text-xs text-muted">
                          {c.role.replaceAll('_', ' ')}
                          {c.credit ? ` · ${c.credit}` : ''}
                          {c.movie.year ? ` · ${c.movie.year}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="rounded-lg border border-border p-2 text-muted hover:border-red-500/50 hover:text-red-600"
                        aria-label="Remove crew credit"
                        onClick={() => removeCredit.mutate({ id: c.id, kind: 'crew' })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </>
  );
}
