import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';
import { apiDelete, apiGet, apiPostForm, ApiClientError } from '../../api/client.ts';

type MovieOption = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  year?: number | null;
  _count?: { videos: number; scripts: number };
};

type ScriptRow = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  type: string;
  pdfUrl: string;
  writers?: string | null;
  year?: number | null;
  movie?: { slug: string; titleEn: string } | null;
};

const SCRIPT_TYPES = ['SCREENPLAY', 'DIALOGUE', 'TREATMENT', 'SYNOPSIS', 'OTHER'] as const;

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent';
const labelClass = 'block text-xs font-medium uppercase tracking-wider text-muted';
const btnPrimary =
  'rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50';
const btnGhost =
  'rounded-xl border border-border px-3 py-1.5 text-xs text-muted transition hover:border-cinema hover:text-cinema';

export default function AdminMediaPage() {
  const qc = useQueryClient();
  const [movieQuery, setMovieQuery] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [selectedMovie, setSelectedMovie] = useState<MovieOption | null>(null);

  const [scriptTitleEn, setScriptTitleEn] = useState('');
  const [scriptTitleKn, setScriptTitleKn] = useState('');
  const [scriptType, setScriptType] = useState<(typeof SCRIPT_TYPES)[number]>('SCREENPLAY');
  const [scriptWriters, setScriptWriters] = useState('');
  const [scriptYear, setScriptYear] = useState('');
  const [scriptSummary, setScriptSummary] = useState('');
  const [scriptFile, setScriptFile] = useState<File | null>(null);
  const [scriptMsg, setScriptMsg] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(movieQuery.trim()), 250);
    return () => window.clearTimeout(t);
  }, [movieQuery]);

  const movies = useQuery({
    queryKey: ['admin-movies', debouncedQ],
    queryFn: () =>
      apiGet<{ data: MovieOption[] }>(
        `/admin/movies?pageSize=12${debouncedQ ? `&q=${encodeURIComponent(debouncedQ)}` : ''}`,
      ).then((r) => r.data),
  });

  const scripts = useQuery({
    queryKey: ['admin-scripts'],
    queryFn: () =>
      apiGet<{ data: ScriptRow[] }>('/admin/scripts?pageSize=30').then((r) => r.data),
  });

  const uploadScript = useMutation({
    mutationFn: () => {
      if (!scriptFile) throw new Error('PDF required');
      const form = new FormData();
      form.append('pdf', scriptFile);
      form.append('titleEn', scriptTitleEn.trim());
      if (scriptTitleKn.trim()) form.append('titleKn', scriptTitleKn.trim());
      form.append('type', scriptType);
      if (scriptWriters.trim()) form.append('writers', scriptWriters.trim());
      if (scriptYear.trim()) form.append('year', scriptYear.trim());
      if (scriptSummary.trim()) form.append('summaryEn', scriptSummary.trim());
      if (selectedMovie?.slug) form.append('movieSlug', selectedMovie.slug);
      return apiPostForm<{ data: ScriptRow }>('/admin/scripts', form);
    },
    onSuccess: () => {
      setScriptMsg('Script uploaded.');
      setScriptTitleEn('');
      setScriptTitleKn('');
      setScriptWriters('');
      setScriptYear('');
      setScriptSummary('');
      setScriptFile(null);
      void qc.invalidateQueries({ queryKey: ['admin-scripts'] });
      void qc.invalidateQueries({ queryKey: ['scripts'] });
    },
    onError: (err) => {
      setScriptMsg(err instanceof ApiClientError ? err.message : 'Upload failed');
    },
  });

  const deleteScript = useMutation({
    mutationFn: (id: string) => apiDelete(`/admin/scripts/${id}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-scripts'] });
      void qc.invalidateQueries({ queryKey: ['scripts'] });
    },
  });

  function onScriptSubmit(e: FormEvent) {
    e.preventDefault();
    setScriptMsg(null);
    if (!scriptTitleEn.trim()) {
      setScriptMsg('English title is required.');
      return;
    }
    if (!scriptFile) {
      setScriptMsg('Choose a PDF file.');
      return;
    }
    uploadScript.mutate();
  }

  return (
    <>
      <Seo title="Admin Scripts | ಚಿತ್ರಪಟ" path="/admin/scripts" />
      <div className={`${container} py-10`}>
        <p className="font-kannada text-sm text-accent">ಚಿತ್ರಪಟ · Admin</p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Scripts</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Upload movie script PDFs for the public Scripts archive. Trailers and posters are edited
          on each film from the admin movies catalogue.
        </p>
        <p className="mt-2 text-sm">
          <Link to="/admin" className="text-accent hover:underline">
            ← Movies catalogue
          </Link>
        </p>

        <section className="mt-10 border-b border-border/60 pb-10">
          <h2 className="font-display text-xl font-semibold">1. Link to a movie (optional)</h2>
          <p className="mt-1 text-sm text-muted">Search then select — used when uploading a script.</p>
          <input
            value={movieQuery}
            onChange={(e) => setMovieQuery(e.target.value)}
            placeholder="Search title or slug…"
            className={`${fieldClass} mt-4 max-w-xl`}
          />
          {selectedMovie ? (
            <p className="mt-3 text-sm">
              Selected:{' '}
              <span className="font-medium text-text">
                {selectedMovie.titleEn}
                {selectedMovie.year ? ` (${selectedMovie.year})` : ''}
              </span>{' '}
              <button type="button" className={btnGhost} onClick={() => setSelectedMovie(null)}>
                Clear
              </button>
            </p>
          ) : null}
          <ul className="mt-4 max-h-56 divide-y divide-border/50 overflow-y-auto border border-border/60">
            {(movies.data ?? []).map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => setSelectedMovie(m)}
                  className={`flex w-full items-baseline justify-between gap-3 px-3 py-2.5 text-left text-sm transition hover:bg-surface ${
                    selectedMovie?.id === m.id ? 'bg-accent/15' : ''
                  }`}
                >
                  <span className="font-kannada">
                    {m.titleEn}
                    {m.titleKn ? <span className="ml-2 text-muted">{m.titleKn}</span> : null}
                  </span>
                  <span className="shrink-0 text-xs text-muted">
                    {m.year ?? '—'} · {m._count?.videos ?? 0} videos · {m._count?.scripts ?? 0} scripts
                  </span>
                </button>
              </li>
            ))}
            {movies.isFetched && (movies.data?.length ?? 0) === 0 ? (
              <li className="px-3 py-4 text-sm text-muted">No movies found.</li>
            ) : null}
          </ul>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-xl font-semibold">2. Upload script PDF</h2>
          <p className="mt-1 text-sm text-muted">
            Uploads land in the Scripts catalogue and open in the PDF viewer. Link to the selected
            movie when possible.
          </p>
          <form onSubmit={onScriptSubmit} className="mt-6 grid max-w-2xl gap-4">
            <label>
              <span className={labelClass}>Title (English)</span>
              <input
                required
                value={scriptTitleEn}
                onChange={(e) => setScriptTitleEn(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label>
              <span className={labelClass}>Title (Kannada)</span>
              <input value={scriptTitleKn} onChange={(e) => setScriptTitleKn(e.target.value)} className={fieldClass} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                <span className={labelClass}>Type</span>
                <select
                  value={scriptType}
                  onChange={(e) => setScriptType(e.target.value as (typeof SCRIPT_TYPES)[number])}
                  className={fieldClass}
                >
                  {SCRIPT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className={labelClass}>Year</span>
                <input
                  type="number"
                  value={scriptYear}
                  onChange={(e) => setScriptYear(e.target.value)}
                  className={fieldClass}
                />
              </label>
            </div>
            <label>
              <span className={labelClass}>Writers</span>
              <input value={scriptWriters} onChange={(e) => setScriptWriters(e.target.value)} className={fieldClass} />
            </label>
            <label>
              <span className={labelClass}>Summary</span>
              <textarea
                rows={3}
                value={scriptSummary}
                onChange={(e) => setScriptSummary(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label>
              <span className={labelClass}>PDF file</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className={`${fieldClass} file:mr-3 file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-1.5 file:text-xs`}
                onChange={(e) => setScriptFile(e.target.files?.[0] ?? null)}
              />
              {scriptFile ? <p className="mt-1 text-xs text-muted">{scriptFile.name}</p> : null}
            </label>
            <p className="text-xs text-muted">
              Linked movie: {selectedMovie ? selectedMovie.titleEn : 'none (optional)'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className={btnPrimary} disabled={uploadScript.isPending}>
                {uploadScript.isPending ? 'Uploading…' : 'Upload script'}
              </button>
              {scriptMsg ? <p className="text-sm text-muted">{scriptMsg}</p> : null}
            </div>
          </form>

          <div className="mt-10">
            <h3 className="text-xs font-medium uppercase tracking-wider text-muted">Recent scripts</h3>
            <ul className="mt-3 divide-y divide-border/50 border-y border-border/50">
              {(scripts.data ?? []).length === 0 ? (
                <li className="py-3 text-sm text-muted">No scripts yet.</li>
              ) : (
                (scripts.data ?? []).map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-medium">
                        <Link to={`/scripts/${s.slug}`} className="hover:text-accent">
                          {s.titleEn}
                        </Link>
                      </p>
                      <p className="text-xs text-muted">
                        {s.type}
                        {s.movie ? ` · ${s.movie.titleEn}` : ''}
                        {s.writers ? ` · ${s.writers}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={btnGhost}
                      disabled={deleteScript.isPending}
                      onClick={() => deleteScript.mutate(s.id)}
                    >
                      Remove
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      </div>
    </>
  );
}
