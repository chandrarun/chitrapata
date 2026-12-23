import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import { EmptyState } from '../../../components/common/EmptyState.tsx';
import {
  useAdminFilmmakingDepartments,
  useAdminFilmmakingVideos,
  useArchiveFilmmakingVideo,
  useSubmitFilmmakingUrl,
} from '../../../api/filmmakingHooks.ts';
import { ApiClientError } from '../../../api/client.ts';
import { container } from '../../../lib/layout.ts';
import { cn } from '../../../lib/cn.ts';
import { FilmmakingAdminNav } from './FilmmakingAdminNav.tsx';

const STATUSES = [
  '',
  'DISCOVERED',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'UNAVAILABLE',
  'ARCHIVED',
] as const;

export default function FilmmakingLibraryPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [learningNotes, setLearningNotes] = useState('');
  const [deptCodes, setDeptCodes] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const depts = useAdminFilmmakingDepartments();
  const list = useAdminFilmmakingVideos({
    status: status || undefined,
    search: search || undefined,
    page: String(page),
    limit: '24',
  });
  const submit = useSubmitFilmmakingUrl();
  const archive = useArchiveFilmmakingVideo();

  const items = list.data?.data?.items ?? [];
  const total = list.data?.data?.total ?? 0;
  const departments = depts.data?.data ?? [];

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await submit.mutateAsync({
        url: url.trim(),
        title: title.trim() || undefined,
        learningNotes: learningNotes.trim() || undefined,
        departmentCodes: deptCodes.length ? deptCodes : undefined,
      });
      setMessage(`Submitted: ${res.data.title} (${res.data.status})`);
      setUrl('');
      setTitle('');
      setLearningNotes('');
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        setMessage('Duplicate video URL (409).');
        return;
      }
      setMessage(err instanceof ApiClientError ? err.message : 'Submit failed');
    }
  };

  const toggleDept = (code: string) => {
    setDeptCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  return (
    <>
      <Seo title="Filmmaking Library" path="/admin/filmmaking/library" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin/filmmaking" className="hover:text-accent">
            Filmmaking
          </Link>{' '}
          · Library
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Video library</h1>
        <p className="mt-2 text-sm text-muted">
          Curate tutorials by submitting public YouTube/Vimeo URLs. Browser scrape discovery is
          disabled. Do not invent metadata — provide an editorial title (required unless videos.list
          metadata is enabled).
        </p>

        <FilmmakingAdminNav />

        <form
          onSubmit={(e) => void onSubmit(e)}
          className="rounded-xl border border-border bg-surface p-5"
        >
          <h2 className="text-sm font-semibold uppercase tracking-wider text-accent">
            Submit URL
          </h2>
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            className="mt-3 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Editorial title (required)"
            className="mt-3 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <textarea
            value={learningNotes}
            onChange={(e) => setLearningNotes(e.target.value)}
            placeholder="C2A learning notes (optional — do not paste copyrighted transcripts)"
            rows={3}
            className="mt-3 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
          />
          {departments.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {departments.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleDept(d.code)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs transition',
                    deptCodes.includes(d.code)
                      ? 'border-accent bg-accent font-semibold text-[#14241c]'
                      : 'border-border text-muted',
                  )}
                >
                  {d.nameEn}
                </button>
              ))}
            </div>
          ) : null}
          <button
            type="submit"
            disabled={submit.isPending || !url.trim() || !title.trim()}
            className="btn-gold mt-4 text-sm disabled:opacity-50"
          >
            Submit for review
          </button>
          {message ? <p className="mt-3 text-sm text-muted">{message}</p> : null}
        </form>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search library…"
            className="w-full rounded-full border border-border bg-surface px-4 py-2 text-sm outline-none focus:border-accent sm:max-w-xs"
          />
          <div className="flex gap-2 overflow-x-auto scrollbar-hide">
            {STATUSES.map((s) => (
              <button
                key={s || 'all'}
                type="button"
                onClick={() => {
                  setStatus(s);
                  setPage(1);
                }}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1.5 text-xs',
                  status === s
                    ? 'border-accent bg-accent font-semibold text-[#14241c]'
                    : 'border-border bg-surface text-muted',
                )}
              >
                {s || 'All'}
              </button>
            ))}
          </div>
        </div>

        {list.isLoading ? (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-36 w-full rounded-xl" />
            ))}
          </div>
        ) : list.isError ? (
          <div className="mt-6">
            <EmptyState title="Could not load library" actionLabel="Retry" onAction={() => void list.refetch()} />
          </div>
        ) : items.length === 0 ? (
          <div className="mt-6">
            <EmptyState title="No videos" description="Try another status or submit a URL." />
          </div>
        ) : (
          <>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((v) => (
                <li key={v.id} className="rounded-xl border border-border bg-surface p-3">
                  <div className="aspect-video overflow-hidden rounded-lg bg-surface-2">
                    {v.thumbnailUrl ? (
                      <img
                        src={v.thumbnailUrl}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : null}
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-semibold">{v.title}</p>
                  <p className="mt-1 text-[11px] uppercase tracking-wider text-muted">{v.status}</p>
                  <p className="mt-1 line-clamp-1 text-xs text-muted">
                    {v.departments.map((d) => d.nameEn).join(', ') || '—'}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {v.videoUrl ? (
                      <a
                        href={v.videoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-accent hover:underline"
                      >
                        Open
                      </a>
                    ) : null}
                    {v.status !== 'ARCHIVED' ? (
                      <button
                        type="button"
                        disabled={archive.isPending}
                        onClick={() => void archive.mutateAsync({ id: v.id })}
                        className="text-xs text-muted hover:text-red-400"
                      >
                        Archive
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {total > 24 ? (
              <div className="mt-6 flex justify-center gap-3">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-lg border border-border px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-sm text-muted">
                  {page} · {total} total
                </span>
                <button
                  type="button"
                  disabled={page * 24 >= total}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-border px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
