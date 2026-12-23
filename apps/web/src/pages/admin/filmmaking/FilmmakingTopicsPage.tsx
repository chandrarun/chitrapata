import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import { EmptyState } from '../../../components/common/EmptyState.tsx';
import {
  useAdminFilmmakingDepartments,
  useAdminFilmmakingTopics,
} from '../../../api/filmmakingHooks.ts';
import { container } from '../../../lib/layout.ts';
import { cn } from '../../../lib/cn.ts';
import { FilmmakingAdminNav } from './FilmmakingAdminNav.tsx';

export default function FilmmakingTopicsPage() {
  const [departmentId, setDepartmentId] = useState<string>('');
  const depts = useAdminFilmmakingDepartments();
  const topics = useAdminFilmmakingTopics(departmentId || undefined);
  const departments = depts.data?.data ?? [];
  const items = topics.data?.data ?? [];

  return (
    <>
      <Seo title="Filmmaking Topics" path="/admin/filmmaking/topics" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin/filmmaking" className="hover:text-accent">
            Filmmaking
          </Link>{' '}
          · Topics
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Topics</h1>
        <p className="mt-2 text-sm text-muted">Topics grouped by department from the API.</p>

        <FilmmakingAdminNav />

        <div className="flex gap-2 overflow-x-auto scrollbar-hide">
          <button
            type="button"
            onClick={() => setDepartmentId('')}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1.5 text-xs',
              !departmentId
                ? 'border-accent bg-accent font-semibold text-[#14241c]'
                : 'border-border bg-surface text-muted',
            )}
          >
            All
          </button>
          {departments.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDepartmentId(d.id)}
              className={cn(
                'shrink-0 rounded-full border px-3 py-1.5 text-xs',
                departmentId === d.id
                  ? 'border-accent bg-accent font-semibold text-[#14241c]'
                  : 'border-border bg-surface text-muted',
              )}
            >
              {d.nameEn}
            </button>
          ))}
        </div>

        {topics.isLoading || depts.isLoading ? (
          <div className="mt-6 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-lg" />
            ))}
          </div>
        ) : topics.isError ? (
          <div className="mt-6">
            <EmptyState
              title="Could not load topics"
              actionLabel="Retry"
              onAction={() => void topics.refetch()}
            />
          </div>
        ) : items.length === 0 ? (
          <div className="mt-6">
            <EmptyState title="No topics" description="No topics for this filter." />
          </div>
        ) : (
          <ul className="mt-6 divide-y divide-border border-y border-border">
            {items.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-text">{t.nameEn}</p>
                  <p className="text-xs text-muted">
                    /{t.slug}
                    {t.department?.nameEn ? ` · ${t.department.nameEn}` : ''}
                    {!t.isActive ? ' · inactive' : ''}
                  </p>
                  {t.descriptionEn ? (
                    <p className="mt-1 text-xs text-muted line-clamp-2">{t.descriptionEn}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
