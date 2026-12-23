import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import { EmptyState } from '../../../components/common/EmptyState.tsx';
import {
  useAdminFilmmakingVideos,
  useApproveFilmmakingVideo,
  useRejectFilmmakingVideo,
  usePatchFilmmakingVideo,
  type FilmmakingAdminVideo,
} from '../../../api/filmmakingHooks.ts';
import { ApiClientError } from '../../../api/client.ts';
import { container } from '../../../lib/layout.ts';
import { FilmmakingAdminNav } from './FilmmakingAdminNav.tsx';

function Score({ label, value }: { label: string; value: number | null | undefined }) {
  if (value == null) return null;
  return (
    <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[11px] tabular-nums text-muted">
      {label} {Math.round(value * (value <= 1 ? 100 : 1))}
      {value <= 1 ? '%' : ''}
    </span>
  );
}

function PendingCard({
  video,
  busy,
  onApprove,
  onReject,
  onSave,
}: {
  video: FilmmakingAdminVideo;
  busy: boolean;
  onApprove: (note?: string) => void;
  onReject: (reason?: string) => void;
  onSave: (patch: {
    title: string;
    description: string | null;
    channelName: string | null;
  }) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description ?? '');
  const [channelName, setChannelName] = useState(video.channelName ?? '');
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const saveEdits = async () => {
    setSaving(true);
    setSaveMsg(null);
    try {
      await onSave({
        title: title.trim() || video.title,
        description: description.trim() || null,
        channelName: channelName.trim() || null,
      });
      setSaveMsg('Saved corrections.');
      setEditing(false);
    } catch (err) {
      setSaveMsg(err instanceof ApiClientError ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className="aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-surface-2 sm:w-48">
          {video.thumbnailUrl ? (
            <img src={video.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-text">{video.title}</h2>
          <p className="mt-1 text-xs text-muted">
            {[video.channelName, video.platform, video.language, video.contentType]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="mt-1 text-xs text-muted">
            {video.departments.map((d) => d.nameEn).join(', ') || 'No department'}
            {video.topics.length
              ? ` · ${video.topics.map((t) => t.nameEn).join(', ')}`
              : ''}
          </p>

          <div className="mt-2 flex flex-wrap gap-1.5">
            <Score label="Quality" value={video.qualityScore} />
            <Score label="Relevance" value={video.relevanceScore} />
            <Score label="Lang" value={video.languageConfidence} />
          </div>

          {video.classificationReason ? (
            <p className="mt-3 text-sm text-muted">
              <span className="font-medium text-text">Reason: </span>
              {video.classificationReason}
            </p>
          ) : null}

          {video.evidence && video.evidence.length > 0 ? (
            <details className="mt-3">
              <summary className="cursor-pointer text-xs text-accent">
                Evidence ({video.evidence.length})
              </summary>
              <ul className="mt-2 space-y-2 text-xs text-muted">
                {video.evidence.map((e) => (
                  <li key={e.id} className="rounded-lg border border-border/60 bg-surface-2/50 p-2">
                    <p className="font-medium text-text">{e.evidenceType ?? 'evidence'}</p>
                    {e.evidenceText ? <p className="mt-1">{e.evidenceText}</p> : null}
                    {e.sourceUrl ? (
                      <a
                        href={e.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block text-accent hover:underline"
                      >
                        Source
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {video.videoUrl ? (
            <a
              href={video.videoUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block text-sm text-accent hover:underline"
            >
              Open original
            </a>
          ) : null}

          <div className="mt-3">
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              className="text-xs text-muted underline-offset-2 hover:text-accent hover:underline"
            >
              {editing ? 'Hide corrections' : 'Fix metadata errors'}
            </button>
            {editing ? (
              <div className="mt-3 space-y-2 rounded-lg border border-border/60 bg-bg p-3">
                <label className="block text-xs text-muted">
                  Title
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent"
                  />
                </label>
                <label className="block text-xs text-muted">
                  Channel
                  <input
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent"
                  />
                </label>
                <label className="block text-xs text-muted">
                  Description / note
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text outline-none focus:border-accent"
                  />
                </label>
                <button
                  type="button"
                  disabled={saving || busy}
                  onClick={() => void saveEdits()}
                  className="rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save corrections'}
                </button>
                {saveMsg ? <p className="text-xs text-muted">{saveMsg}</p> : null}
              </div>
            ) : null}
          </div>

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional review note"
            rows={2}
            className="mt-3 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onApprove(note.trim() || undefined)}
              className="btn-gold text-sm disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onReject(note.trim() || undefined)}
              className="rounded-lg border border-border px-4 py-2 text-sm text-muted transition hover:border-red-400 hover:text-red-400 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

export default function FilmmakingPendingPage() {
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState<string | null>(null);
  const list = useAdminFilmmakingVideos({
    status: 'PENDING_REVIEW',
    page: String(page),
    limit: '20',
  });
  const approve = useApproveFilmmakingVideo();
  const reject = useRejectFilmmakingVideo();
  const patch = usePatchFilmmakingVideo();
  const items = list.data?.data?.items ?? [];
  const total = list.data?.data?.total ?? 0;
  const busy = approve.isPending || reject.isPending;

  const handleApprove = async (id: string, note?: string) => {
    setMessage(null);
    try {
      await approve.mutateAsync({ id, note });
      setMessage('Approved.');
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : 'Approve failed');
    }
  };

  const handleReject = async (id: string, reason?: string) => {
    setMessage(null);
    try {
      await reject.mutateAsync({ id, reason });
      setMessage('Rejected.');
    } catch (err) {
      setMessage(err instanceof ApiClientError ? err.message : 'Reject failed');
    }
  };

  const handleSave = async (
    id: string,
    body: { title: string; description: string | null; channelName: string | null },
  ) => {
    await patch.mutateAsync({
      id,
      title: body.title,
      description: body.description,
      channelName: body.channelName,
    });
  };

  return (
    <>
      <Seo title="Pending Filmmaking Videos" path="/admin/filmmaking/pending" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin/filmmaking" className="hover:text-accent">
            Filmmaking
          </Link>{' '}
          · Pending
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Pending review</h1>
        <p className="mt-2 text-sm text-muted">
          {total} video{total === 1 ? '' : 's'} awaiting decision. Fix metadata errors before
          approving.
        </p>

        <FilmmakingAdminNav />

        {message ? <p className="mb-4 text-sm text-muted">{message}</p> : null}

        {list.isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full rounded-xl" />
            ))}
          </div>
        ) : list.isError ? (
          <EmptyState title="Could not load pending" actionLabel="Retry" onAction={() => void list.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title="No pending videos" description="The review queue is empty." />
        ) : (
          <>
            <ul className="space-y-4">
              {items.map((v) => (
                <PendingCard
                  key={v.id}
                  video={v}
                  busy={busy}
                  onApprove={(note) => void handleApprove(v.id, note)}
                  onReject={(note) => void handleReject(v.id, note)}
                  onSave={(body) => handleSave(v.id, body)}
                />
              ))}
            </ul>

            {total > 20 ? (
              <div className="mt-8 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-sm text-muted">{page}</span>
                <button
                  type="button"
                  disabled={page * 20 >= total}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-40"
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
