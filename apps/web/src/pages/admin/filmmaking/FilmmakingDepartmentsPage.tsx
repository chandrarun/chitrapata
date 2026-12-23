import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import { EmptyState } from '../../../components/common/EmptyState.tsx';
import {
  useAdminFilmmakingDepartments,
  usePatchFilmmakingDepartment,
  type FilmmakingAdminDepartment,
} from '../../../api/filmmakingHooks.ts';
import { ApiClientError } from '../../../api/client.ts';
import { container } from '../../../lib/layout.ts';
import { FilmmakingAdminNav } from './FilmmakingAdminNav.tsx';

function DepartmentEditor({ dept }: { dept: FilmmakingAdminDepartment }) {
  const patch = usePatchFilmmakingDepartment();
  const [nameEn, setNameEn] = useState(dept.nameEn);
  const [descriptionEn, setDescriptionEn] = useState(dept.descriptionEn ?? '');
  const [isActive, setIsActive] = useState(dept.isActive);
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    setMsg(null);
    try {
      await patch.mutateAsync({
        id: dept.id,
        nameEn,
        descriptionEn: descriptionEn.trim() || null,
        isActive,
      });
      setMsg('Saved.');
    } catch (err) {
      setMsg(err instanceof ApiClientError ? err.message : 'Save failed');
    }
  };

  return (
    <li className="rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted">{dept.code}</p>
          <p className="text-xs text-muted">/{dept.slug}</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Active
        </label>
      </div>
      <label className="mt-3 block text-xs text-muted">
        Name
        <input
          value={nameEn}
          onChange={(e) => setNameEn(e.target.value)}
          className="mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-accent"
        />
      </label>
      <label className="mt-3 block text-xs text-muted">
        Description
        <textarea
          value={descriptionEn}
          onChange={(e) => setDescriptionEn(e.target.value)}
          rows={3}
          className="mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-accent"
        />
      </label>
      {dept._count ? (
        <p className="mt-2 text-xs text-muted">
          {dept._count.topics} topics · {dept._count.videos} linked videos (compare soft quality
          targets on the dashboard)
        </p>
      ) : null}
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          disabled={patch.isPending}
          onClick={() => void save()}
          className="btn-gold text-sm disabled:opacity-50"
        >
          Save
        </button>
        {msg ? <span className="text-xs text-muted">{msg}</span> : null}
      </div>
    </li>
  );
}

export default function FilmmakingDepartmentsPage() {
  const { data, isLoading, isError, refetch } = useAdminFilmmakingDepartments();
  const departments = data?.data ?? [];

  return (
    <>
      <Seo title="Filmmaking Departments" path="/admin/filmmaking/departments" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin/filmmaking" className="hover:text-accent">
            Filmmaking
          </Link>{' '}
          · Departments
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Departments</h1>
        <p className="mt-2 text-sm text-muted">Edit public names, descriptions, and active state.</p>

        <FilmmakingAdminNav />

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-48 w-full rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title="Could not load departments" actionLabel="Retry" onAction={() => void refetch()} />
        ) : departments.length === 0 ? (
          <EmptyState title="No departments" />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {departments.map((d) => (
              <DepartmentEditor key={d.id} dept={d} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
