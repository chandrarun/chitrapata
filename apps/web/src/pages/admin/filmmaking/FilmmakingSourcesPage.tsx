import { Link } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import { EmptyState } from '../../../components/common/EmptyState.tsx';
import { useAdminFilmmakingSources } from '../../../api/filmmakingHooks.ts';
import { container } from '../../../lib/layout.ts';
import { FilmmakingAdminNav } from './FilmmakingAdminNav.tsx';

export default function FilmmakingSourcesPage() {
  const { data, isLoading, isError, refetch } = useAdminFilmmakingSources();
  const sources = data?.data ?? [];

  return (
    <>
      <Seo title="Filmmaking Sources" path="/admin/filmmaking/sources" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin/filmmaking" className="hover:text-accent">
            Filmmaking
          </Link>{' '}
          · Sources
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Trusted sources</h1>
        <p className="mt-2 text-sm text-muted">
          Authority-ranked channels and sites used for educational discovery.
        </p>

        <FilmmakingAdminNav />

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title="Could not load sources" actionLabel="Retry" onAction={() => void refetch()} />
        ) : sources.length === 0 ? (
          <EmptyState title="No sources" description="Trusted sources will appear here when configured." />
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {sources.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                <div className="min-w-0">
                  <p className="font-medium text-text">{s.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {s.sourceType}
                    {!s.active ? ' · inactive' : ''}
                    {s.official ? ' · official' : ''}
                  </p>
                  {s.departments && s.departments.length > 0 ? (
                    <p className="mt-1 text-xs text-muted">{s.departments.join(', ')}</p>
                  ) : null}
                </div>
                <div className="shrink-0 text-right text-xs text-muted">
                  <p>Authority {s.authorityLevel}</p>
                  {s.reliabilityScore != null ? (
                    <p className="mt-0.5">Reliability {s.reliabilityScore}</p>
                  ) : null}
                  <a
                    href={s.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-accent hover:underline"
                  >
                    Visit
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
