import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import { EmptyState } from '../../../components/common/EmptyState.tsx';
import {
  useAddFilmmakingLink,
  useAdminFilmmakingDepartments,
  useAdminFilmmakingVideos,
  useCreateFilmmakingDepartment,
  useDeleteFilmmakingDepartment,
  useDeleteFilmmakingVideo,
  useFilmmakingLinkPreview,
  usePatchFilmmakingDepartment,
  usePatchFilmmakingVideo,
  useReorderFilmmakingDepartments,
  useReorderFilmmakingVideos,
  useSetFilmmakingVideoStatus,
  useUploadFilmmakingVideo,
  FILMMAKING_LANGUAGES,
  type FilmmakingAdminDepartment,
  type FilmmakingAdminVideo,
  type FilmmakingLanguage,
  type FilmmakingStatusAction,
} from '../../../api/filmmakingHooks.ts';
import { ApiClientError } from '../../../api/client.ts';
import { container } from '../../../lib/layout.ts';
import { cn } from '../../../lib/cn.ts';

const MAX_UPLOAD_MB = 50;

const inputClass =
  'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent';
const smallBtn =
  'rounded-md border border-border px-2 py-1 text-xs text-muted transition hover:border-accent hover:text-accent disabled:opacity-40';

type StatusFilter = 'ALL' | 'APPROVED' | 'PENDING_REVIEW' | 'ARCHIVED';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'APPROVED', label: 'Published' },
  { value: 'PENDING_REVIEW', label: 'Draft' },
  { value: 'ARCHIVED', label: 'Archived' },
];

function statusLabel(status: string): string {
  if (status === 'APPROVED') return 'Published';
  if (status === 'PENDING_REVIEW' || status === 'DISCOVERED') return 'Draft';
  if (status === 'ARCHIVED') return 'Archived';
  if (status === 'REJECTED') return 'Rejected';
  if (status === 'UNAVAILABLE') return 'Unavailable';
  return status;
}

function statusTone(status: string): string {
  if (status === 'APPROVED') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
  if (status === 'ARCHIVED' || status === 'REJECTED') return 'border-border bg-surface-2 text-muted';
  if (status === 'UNAVAILABLE') return 'border-red-500/40 bg-red-500/10 text-red-300';
  return 'border-amber-500/40 bg-amber-500/10 text-amber-300';
}

function platformLabel(platform: string): string {
  if (platform === 'UPLOAD') return 'Uploaded';
  if (platform === 'VIMEO') return 'Vimeo';
  return 'YouTube';
}

function languageLabel(language: string): string {
  return (
    FILMMAKING_LANGUAGES.find((l) => l.value === language)?.label ??
    language.charAt(0) + language.slice(1).toLowerCase()
  );
}

function toFilmmakingLanguage(language: string): FilmmakingLanguage {
  return FILMMAKING_LANGUAGES.some((l) => l.value === language)
    ? (language as FilmmakingLanguage)
    : 'ENGLISH';
}

function LanguageSelect({
  value,
  onChange,
}: {
  value: FilmmakingLanguage;
  onChange: (value: FilmmakingLanguage) => void;
}) {
  return (
    <label className="text-xs text-muted">
      Video language
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as FilmmakingLanguage)}
        className={cn(inputClass, 'mt-1')}
      >
        {FILMMAKING_LANGUAGES.map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback;
}

function swap<T>(list: T[], a: number, b: number): T[] {
  const next = [...list];
  [next[a], next[b]] = [next[b]!, next[a]!];
  return next;
}

export default function FilmmakingManagerPage() {
  const [params, setParams] = useSearchParams();
  const depts = useAdminFilmmakingDepartments();
  const departments = useMemo(() => depts.data?.data ?? [], [depts.data]);
  const selectedId = params.get('dept') ?? '';
  const selected = departments.find((d) => d.id === selectedId) ?? departments[0] ?? null;

  const selectDepartment = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('dept', id);
    setParams(next, { replace: true });
  };

  return (
    <>
      <Seo title="Filmmaking tutorials" path="/admin/filmmaking" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">Admin · Filmmaking</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-3xl font-semibold">Filmmaking tutorials</h1>
          <Link to="/filmmaking" className="text-sm text-accent hover:underline">
            View public page →
          </Link>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Add tutorials to each department as a YouTube/Vimeo link or an uploaded video. Only{' '}
          <span className="text-text">Published</span> tutorials are shown to visitors, in the
          order listed here. Departments with no published tutorials are hidden from the public
          page.
        </p>

        {depts.isLoading ? (
          <div className="mt-8 grid gap-6 lg:grid-cols-[18rem_1fr]">
            <Skeleton className="h-96 w-full rounded-xl" />
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        ) : depts.isError ? (
          <div className="mt-8">
            <EmptyState
              title="Could not load departments"
              actionLabel="Retry"
              onAction={() => void depts.refetch()}
            />
          </div>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-[18rem_1fr]">
            <DepartmentSidebar
              departments={departments}
              selectedId={selected?.id ?? null}
              onSelect={selectDepartment}
            />
            {selected ? (
              <DepartmentPanel
                key={selected.id}
                department={selected}
                departments={departments}
                onDeleted={() => {
                  const fallback = departments.find((d) => d.id !== selected.id);
                  if (fallback) selectDepartment(fallback.id);
                }}
              />
            ) : (
              <EmptyState
                title="No departments yet"
                description="Create a department on the left to start adding tutorials."
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}

// ── Departments ─────────────────────────────────────────────────────────────

function DepartmentSidebar({
  departments,
  selectedId,
  onSelect,
}: {
  departments: FilmmakingAdminDepartment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const create = useCreateFilmmakingDepartment();
  const reorder = useReorderFilmmakingDepartments();
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      const res = await create.mutateAsync({ nameEn: name.trim() });
      setName('');
      onSelect(res.data.id);
    } catch (err) {
      setMessage(errorMessage(err, 'Could not create department'));
    }
  };

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= departments.length) return;
    reorder.mutate(swap(departments, index, target).map((d) => d.id));
  };

  return (
    <aside className="h-fit rounded-xl border border-border bg-surface p-3">
      <h2 className="px-2 pt-1 text-xs font-semibold uppercase tracking-wider text-accent">
        Departments
      </h2>
      <ol className="mt-2 space-y-1">
        {departments.map((d, i) => (
          <li key={d.id} className="group flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelect(d.id)}
              className={cn(
                'flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm transition',
                d.id === selectedId
                  ? 'bg-accent font-semibold text-[#14241c]'
                  : 'text-text hover:bg-surface-2',
              )}
            >
              <span className="truncate">
                {i + 1}. {d.nameEn}
                {!d.isActive ? <span className="ml-1 text-[10px] uppercase">(hidden)</span> : null}
              </span>
              <span
                className={cn(
                  'shrink-0 text-[11px]',
                  d.id === selectedId ? 'text-[#14241c]/80' : 'text-muted',
                )}
                title="Published / total tutorials"
              >
                {d.publishedCount}/{d._count?.videos ?? 0}
              </span>
            </button>
            <div className="flex flex-col">
              <button
                type="button"
                aria-label={`Move ${d.nameEn} up`}
                disabled={i === 0 || reorder.isPending}
                onClick={() => move(i, -1)}
                className="px-1 text-[10px] leading-none text-muted hover:text-accent disabled:opacity-30"
              >
                ▲
              </button>
              <button
                type="button"
                aria-label={`Move ${d.nameEn} down`}
                disabled={i === departments.length - 1 || reorder.isPending}
                onClick={() => move(i, 1)}
                className="px-1 text-[10px] leading-none text-muted hover:text-accent disabled:opacity-30"
              >
                ▼
              </button>
            </div>
          </li>
        ))}
      </ol>
      <form onSubmit={(e) => void onCreate(e)} className="mt-3 border-t border-border pt-3">
        <label className="px-1 text-xs text-muted" htmlFor="new-department">
          New department
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="new-department"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sound Design"
            maxLength={80}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={!name.trim() || create.isPending}
            className="btn-gold shrink-0 px-3 text-sm disabled:opacity-50"
          >
            Add
          </button>
        </div>
        {message ? <p className="mt-2 text-xs text-red-400">{message}</p> : null}
      </form>
    </aside>
  );
}

function DepartmentPanel({
  department,
  departments,
  onDeleted,
}: {
  department: FilmmakingAdminDepartment;
  departments: FilmmakingAdminDepartment[];
  onDeleted: () => void;
}) {
  const patchDept = usePatchFilmmakingDepartment();
  const deleteDept = useDeleteFilmmakingDepartment();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(department.nameEn);
  const [description, setDescription] = useState(department.descriptionEn ?? '');
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [message, setMessage] = useState<string | null>(null);

  const videos = useAdminFilmmakingVideos({ departmentId: department.id, limit: '200' });
  const all = useMemo(() => videos.data?.data?.items ?? [], [videos.data]);
  const visible =
    filter === 'ALL'
      ? all
      : all.filter((v) =>
          filter === 'PENDING_REVIEW'
            ? v.status === 'PENDING_REVIEW' || v.status === 'DISCOVERED'
            : v.status === filter,
        );
  const totalCount = department._count?.videos ?? 0;

  const saveDepartment = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await patchDept.mutateAsync({
        id: department.id,
        nameEn: name.trim(),
        descriptionEn: description.trim() || null,
      });
      setEditing(false);
    } catch (err) {
      setMessage(errorMessage(err, 'Could not save department'));
    }
  };

  const toggleVisible = async () => {
    setMessage(null);
    try {
      await patchDept.mutateAsync({ id: department.id, isActive: !department.isActive });
    } catch (err) {
      setMessage(errorMessage(err, 'Could not update department'));
    }
  };

  const removeDepartment = async () => {
    if (!window.confirm(`Delete the "${department.nameEn}" department?`)) return;
    setMessage(null);
    try {
      await deleteDept.mutateAsync(department.id);
      onDeleted();
    } catch (err) {
      setMessage(errorMessage(err, 'Could not delete department'));
    }
  };

  return (
    <section className="min-w-0">
      <div className="rounded-xl border border-border bg-surface p-5">
        {editing ? (
          <form onSubmit={(e) => void saveDepartment(e)} className="space-y-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
              className={inputClass}
              aria-label="Department name"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="Short description shown on the public page"
              className={inputClass}
              aria-label="Department description"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!name.trim() || patchDept.isPending}
                className="btn-gold text-sm disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setName(department.nameEn);
                  setDescription(department.descriptionEn ?? '');
                }}
                className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-semibold">
                {department.nameEn}
                {!department.isActive ? (
                  <span className="ml-2 align-middle text-xs font-normal uppercase text-muted">
                    hidden
                  </span>
                ) : null}
              </h2>
              {department.descriptionEn ? (
                <p className="mt-1 max-w-xl text-sm text-muted">{department.descriptionEn}</p>
              ) : null}
              <p className="mt-2 text-xs text-muted">
                {department.publishedCount} published · {totalCount} total
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setEditing(true)} className={smallBtn}>
                Rename
              </button>
              <button
                type="button"
                onClick={() => void toggleVisible()}
                disabled={patchDept.isPending}
                className={smallBtn}
              >
                {department.isActive ? 'Hide from public' : 'Show on public'}
              </button>
              <button
                type="button"
                onClick={() => void removeDepartment()}
                disabled={totalCount > 0 || deleteDept.isPending}
                title={totalCount > 0 ? 'Move or delete its tutorials first' : undefined}
                className={cn(smallBtn, 'hover:border-red-400 hover:text-red-400')}
              >
                Delete
              </button>
            </div>
          </div>
        )}
        {message ? <p className="mt-3 text-sm text-red-400">{message}</p> : null}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto scrollbar-hide">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-xs',
                filter === f.value
                  ? 'border-accent bg-accent font-semibold text-[#14241c]'
                  : 'border-border bg-surface text-muted',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="btn-gold text-sm"
        >
          {adding ? 'Close' : '+ Add tutorial'}
        </button>
      </div>

      {adding ? (
        <AddTutorialForm
          departments={departments}
          defaultDepartmentId={department.id}
          onDone={() => setAdding(false)}
        />
      ) : null}

      {videos.isLoading ? (
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : videos.isError ? (
        <div className="mt-4">
          <EmptyState
            title="Could not load tutorials"
            actionLabel="Retry"
            onAction={() => void videos.refetch()}
          />
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title={all.length === 0 ? 'No tutorials yet' : 'Nothing in this filter'}
            description={
              all.length === 0
                ? 'Use “Add tutorial” to add a YouTube link or upload a video.'
                : 'Try another status.'
            }
          />
        </div>
      ) : (
        <ol className="mt-4 space-y-3">
          {visible.map((v, i) => (
            <TutorialRow
              key={v.id}
              video={v}
              position={all.findIndex((x) => x.id === v.id) + 1}
              departmentId={department.id}
              departments={departments}
              allInDepartment={all}
              prevId={visible[i - 1]?.id ?? null}
              nextId={visible[i + 1]?.id ?? null}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

// ── Tutorials ───────────────────────────────────────────────────────────────

function TutorialRow({
  video,
  position,
  departmentId,
  departments,
  allInDepartment,
  prevId,
  nextId,
}: {
  video: FilmmakingAdminVideo;
  position: number;
  departmentId: string;
  departments: FilmmakingAdminDepartment[];
  allInDepartment: FilmmakingAdminVideo[];
  prevId: string | null;
  nextId: string | null;
}) {
  const reorder = useReorderFilmmakingVideos();
  const setStatus = useSetFilmmakingVideoStatus();
  const remove = useDeleteFilmmakingVideo();
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const moveNextTo = (otherId: string | null) => {
    if (!otherId) return;
    const ids = allInDepartment.map((v) => v.id);
    const a = ids.indexOf(video.id);
    const b = ids.indexOf(otherId);
    if (a < 0 || b < 0) return;
    reorder.mutate({ departmentId, videoIds: swap(ids, a, b) });
  };

  const changeStatus = async (action: FilmmakingStatusAction) => {
    setMessage(null);
    try {
      await setStatus.mutateAsync({ id: video.id, action });
    } catch (err) {
      setMessage(errorMessage(err, 'Could not update status'));
    }
  };

  const onDelete = async () => {
    const warning =
      video.platform === 'UPLOAD'
        ? `Permanently delete "${video.title}" and its uploaded file?`
        : `Permanently delete "${video.title}"? (Archive keeps it in the library instead.)`;
    if (!window.confirm(warning)) return;
    setMessage(null);
    try {
      await remove.mutateAsync(video.id);
    } catch (err) {
      setMessage(errorMessage(err, 'Could not delete tutorial'));
    }
  };

  const isPublished = video.status === 'APPROVED';
  const isArchived = video.status === 'ARCHIVED';
  const busy = setStatus.isPending || remove.isPending;

  return (
    <li className="rounded-xl border border-border bg-surface p-3">
      <div className="flex gap-3">
        <div className="flex flex-col items-center justify-center gap-1">
          <button
            type="button"
            aria-label="Move up"
            disabled={!prevId || reorder.isPending}
            onClick={() => moveNextTo(prevId)}
            className="px-1 text-xs text-muted hover:text-accent disabled:opacity-30"
          >
            ▲
          </button>
          <span className="text-xs font-semibold text-muted">{position}</span>
          <button
            type="button"
            aria-label="Move down"
            disabled={!nextId || reorder.isPending}
            onClick={() => moveNextTo(nextId)}
            className="px-1 text-xs text-muted hover:text-accent disabled:opacity-30"
          >
            ▼
          </button>
        </div>
        <div className="aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-surface-2 sm:w-40">
          {video.thumbnailUrl ? (
            <img src={video.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="flex h-full items-center justify-center text-[11px] text-muted">
              {platformLabel(video.platform)} video
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                statusTone(video.status),
              )}
            >
              {statusLabel(video.status)}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-muted">
              {platformLabel(video.platform)} · {languageLabel(video.language)}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-sm font-semibold">{video.title}</p>
          <p className="mt-0.5 line-clamp-1 text-xs text-muted">
            {video.channelName || 'No channel name'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {isPublished ? (
              <button type="button" disabled={busy} onClick={() => void changeStatus('unpublish')} className={smallBtn}>
                Move to draft
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void changeStatus('approve')}
                className={cn(smallBtn, 'border-accent/60 text-accent')}
              >
                {isArchived ? 'Restore & publish' : 'Publish'}
              </button>
            )}
            {!isArchived ? (
              <button type="button" disabled={busy} onClick={() => void changeStatus('archive')} className={smallBtn}>
                Archive
              </button>
            ) : null}
            <button type="button" onClick={() => setEditing((v) => !v)} className={smallBtn}>
              {editing ? 'Close edit' : 'Edit'}
            </button>
            {video.videoUrl ? (
              <a href={video.videoUrl} target="_blank" rel="noreferrer" className={smallBtn}>
                Open
              </a>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => void onDelete()}
              className={cn(smallBtn, 'hover:border-red-400 hover:text-red-400')}
            >
              Delete
            </button>
          </div>
          {message ? <p className="mt-2 text-xs text-red-400">{message}</p> : null}
        </div>
      </div>
      {editing ? (
        <EditTutorialForm
          video={video}
          departmentId={departmentId}
          departments={departments}
          onDone={() => setEditing(false)}
        />
      ) : null}
    </li>
  );
}

function EditTutorialForm({
  video,
  departmentId,
  departments,
  onDone,
}: {
  video: FilmmakingAdminVideo;
  departmentId: string;
  departments: FilmmakingAdminDepartment[];
  onDone: () => void;
}) {
  const patch = usePatchFilmmakingVideo();
  const [title, setTitle] = useState(video.title);
  const [channelName, setChannelName] = useState(video.channelName ?? '');
  const [channelUrl, setChannelUrl] = useState(video.channelUrl ?? '');
  const [description, setDescription] = useState(video.description ?? '');
  const [targetDept, setTargetDept] = useState(departmentId);
  const [language, setLanguage] = useState(toFilmmakingLanguage(video.language));
  const [message, setMessage] = useState<string | null>(null);

  const onSave = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await patch.mutateAsync({
        id: video.id,
        title: title.trim(),
        channelName: channelName.trim() || null,
        channelUrl: channelUrl.trim() || null,
        description: description.trim() || null,
        language,
        ...(targetDept !== departmentId ? { departmentId: targetDept } : {}),
      });
      onDone();
    } catch (err) {
      setMessage(errorMessage(err, 'Could not save tutorial'));
    }
  };

  return (
    <form
      onSubmit={(e) => void onSave(e)}
      className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2"
    >
      <label className="text-xs text-muted sm:col-span-2">
        Tutorial title
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={200}
          className={cn(inputClass, 'mt-1')}
        />
      </label>
      <label className="text-xs text-muted">
        YouTube channel / creator name
        <input
          value={channelName}
          onChange={(e) => setChannelName(e.target.value)}
          maxLength={120}
          className={cn(inputClass, 'mt-1')}
        />
      </label>
      <label className="text-xs text-muted">
        Channel link (optional)
        <input
          type="url"
          value={channelUrl}
          onChange={(e) => setChannelUrl(e.target.value)}
          placeholder="https://www.youtube.com/@channel"
          className={cn(inputClass, 'mt-1')}
        />
      </label>
      <label className="text-xs text-muted sm:col-span-2">
        Description (optional)
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className={cn(inputClass, 'mt-1')}
        />
      </label>
      <label className="text-xs text-muted">
        Department
        <select
          value={targetDept}
          onChange={(e) => setTargetDept(e.target.value)}
          className={cn(inputClass, 'mt-1')}
        >
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nameEn}
            </option>
          ))}
        </select>
        {targetDept !== departmentId ? (
          <span className="mt-1 block text-[11px]">It will be added to the end of that department.</span>
        ) : null}
      </label>
      <LanguageSelect value={language} onChange={setLanguage} />
      <div className="flex items-end gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={!title.trim() || patch.isPending}
          className="btn-gold text-sm disabled:opacity-50"
        >
          {patch.isPending ? 'Saving…' : 'Save changes'}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg border border-border px-3 py-1.5 text-sm text-muted"
        >
          Cancel
        </button>
      </div>
      {message ? <p className="text-sm text-red-400 sm:col-span-2">{message}</p> : null}
    </form>
  );
}

function AddTutorialForm({
  departments,
  defaultDepartmentId,
  onDone,
}: {
  departments: FilmmakingAdminDepartment[];
  defaultDepartmentId: string;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<'link' | 'upload'>('link');
  const [departmentId, setDepartmentId] = useState(defaultDepartmentId);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [channelName, setChannelName] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<FilmmakingLanguage>('ENGLISH');
  const [publish, setPublish] = useState(true);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const preview = useFilmmakingLinkPreview();
  const addLink = useAddFilmmakingLink();
  const upload = useUploadFilmmakingVideo();
  const previewData = preview.data?.data;

  useEffect(() => setDepartmentId(defaultDepartmentId), [defaultDepartmentId]);

  const fetchDetails = async () => {
    if (!url.trim()) return;
    setMessage(null);
    try {
      const res = await preview.mutateAsync(url.trim());
      if (!title.trim() && res.data.title) setTitle(res.data.title);
      if (!channelName.trim() && res.data.channelName) setChannelName(res.data.channelName);
      if (!res.data.available) {
        setMessage('Could not read details for this link — it may be private. Enter them by hand.');
      }
    } catch (err) {
      setMessage(errorMessage(err, 'Could not read that link'));
    }
  };

  const reset = () => {
    setUrl('');
    setTitle('');
    setChannelName('');
    setDescription('');
    setVideoFile(null);
    setThumbFile(null);
    preview.reset();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      if (mode === 'link') {
        await addLink.mutateAsync({
          url: url.trim(),
          departmentId,
          title: title.trim(),
          channelName: channelName.trim() || undefined,
          description: description.trim() || undefined,
          language,
          publish,
        });
      } else {
        if (!videoFile) return;
        if (videoFile.size > MAX_UPLOAD_MB * 1024 * 1024) {
          setMessage(
            `Video is larger than ${MAX_UPLOAD_MB} MB. Upload it to YouTube and add the link instead.`,
          );
          return;
        }
        const form = new FormData();
        form.set('departmentId', departmentId);
        form.set('title', title.trim());
        if (channelName.trim()) form.set('channelName', channelName.trim());
        if (description.trim()) form.set('description', description.trim());
        form.set('language', language);
        form.set('publish', publish ? 'true' : 'false');
        form.set('video', videoFile);
        if (thumbFile) form.set('thumbnail', thumbFile);
        await upload.mutateAsync(form);
      }
      reset();
      onDone();
    } catch (err) {
      setMessage(errorMessage(err, 'Could not add tutorial'));
    }
  };

  const pending = addLink.isPending || upload.isPending;
  const canSubmit =
    Boolean(title.trim()) && Boolean(departmentId) && (mode === 'link' ? Boolean(url.trim()) : Boolean(videoFile));

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="mt-4 rounded-xl border border-accent/40 bg-surface p-5"
    >
      <div className="flex gap-2">
        {(
          [
            ['link', 'YouTube / Vimeo link'],
            ['upload', 'Upload video'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setMode(value);
              setMessage(null);
            }}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs',
              mode === value
                ? 'border-accent bg-accent font-semibold text-[#14241c]'
                : 'border-border text-muted',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {mode === 'link' ? (
          <div className="sm:col-span-2">
            <label className="text-xs text-muted" htmlFor="tutorial-url">
              Video link
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="tutorial-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onBlur={() => void fetchDetails()}
                placeholder="https://www.youtube.com/watch?v=…"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => void fetchDetails()}
                disabled={!url.trim() || preview.isPending}
                className="shrink-0 rounded-lg border border-border px-3 text-sm text-muted hover:text-accent disabled:opacity-50"
              >
                {preview.isPending ? 'Reading…' : 'Fetch details'}
              </button>
            </div>
            {previewData?.existing ? (
              <p className="mt-2 text-xs text-amber-300">
                Already in the library as “{previewData.existing.title}” ({statusLabel(previewData.existing.status)}).
              </p>
            ) : null}
            {previewData?.thumbnailUrl ? (
              <img
                src={previewData.thumbnailUrl}
                alt=""
                className="mt-3 aspect-video w-48 rounded-lg object-cover"
              />
            ) : null}
          </div>
        ) : (
          <>
            <label className="text-xs text-muted">
              Video file (MP4, WebM or MOV, up to {MAX_UPLOAD_MB} MB)
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
                className={cn(inputClass, 'mt-1')}
              />
              {videoFile ? (
                <span className="mt-1 block text-[11px]">
                  {(videoFile.size / (1024 * 1024)).toFixed(1)} MB
                </span>
              ) : null}
            </label>
            <label className="text-xs text-muted">
              Thumbnail image (optional)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setThumbFile(e.target.files?.[0] ?? null)}
                className={cn(inputClass, 'mt-1')}
              />
            </label>
          </>
        )}

        <label className="text-xs text-muted sm:col-span-2">
          Tutorial title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="e.g. Three-act structure explained"
            className={cn(inputClass, 'mt-1')}
          />
        </label>
        <label className="text-xs text-muted">
          {mode === 'link' ? 'YouTube channel name' : 'Creator / channel name (optional)'}
          <input
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            maxLength={120}
            className={cn(inputClass, 'mt-1')}
          />
        </label>
        <label className="text-xs text-muted">
          Department
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className={cn(inputClass, 'mt-1')}
          >
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nameEn}
              </option>
            ))}
          </select>
        </label>
        <LanguageSelect value={language} onChange={setLanguage} />
        <label className="text-xs text-muted sm:col-span-2">
          Description (optional)
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className={cn(inputClass, 'mt-1')}
          />
        </label>
      </div>

      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
        Publish now (otherwise saved as a draft)
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!canSubmit || pending} className="btn-gold text-sm disabled:opacity-50">
          {pending ? (mode === 'upload' ? 'Uploading…' : 'Adding…') : 'Add tutorial'}
        </button>
        {message ? <p className="text-sm text-red-400">{message}</p> : null}
      </div>
    </form>
  );
}
