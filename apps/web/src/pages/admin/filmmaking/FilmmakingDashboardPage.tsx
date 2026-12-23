import { Link } from 'react-router-dom';
import { Seo } from '../../../components/common/Seo.tsx';
import { Skeleton } from '../../../components/common/Skeleton.tsx';
import { EmptyState } from '../../../components/common/EmptyState.tsx';
import { useFilmmakingDashboard } from '../../../api/filmmakingHooks.ts';
import { container } from '../../../lib/layout.ts';
import { FilmmakingAdminNav } from './FilmmakingAdminNav.tsx';

export default function FilmmakingDashboardPage() {
  const { data, isLoading, isError, refetch } = useFilmmakingDashboard();
  const dash = data?.data;

  const cards = dash
    ? ([
        ['Discovered', dash.discovered],
        ['Educational', dash.educational],
        ['Approved', dash.approved],
        ['Pending review', dash.pendingReview],
        ['Rejected', dash.rejected],
        ['Duplicates', dash.duplicates],
        ['Unavailable', dash.unavailable],
        ['Trusted sources', dash.trustedSources],
      ] as const)
    : [];

  return (
    <>
      <Seo title="Filmmaking Admin" path="/admin/filmmaking" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin" className="hover:text-accent">
            Admin
          </Link>{' '}
          · Filmmaking
        </p>
        <h1 className="mt-1 text-3xl font-semibold">Filmmaking Learning Hub</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Curate educational film-craft videos. No difficulty labels — department and topic only.
        </p>

        <FilmmakingAdminNav />

        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : isError || !dash ? (
          <EmptyState title="Could not load dashboard" actionLabel="Retry" onAction={() => void refetch()} />
        ) : (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {cards.map(([label, value]) => (
                <li
                  key={label}
                  className="rounded-xl border border-border bg-surface px-4 py-4"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {label}
                  </p>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-text">{value}</p>
                </li>
              ))}
            </ul>

            {dash.byDepartment.length > 0 ? (
              <section className="mt-10">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-accent">
                  Approved by department
                </h2>
                <p className="mt-2 max-w-2xl text-xs text-muted">
                  Soft quality targets (informational): ~20–40 approved for Script Writing,
                  Direction, and Cinematography; ~15–30 for Music Composition. Prefer curation
                  over catalogue size — no learner difficulty or performance tracking.
                </p>
                <ul className="mt-4 divide-y divide-border border-y border-border">
                  {dash.byDepartment.map((row) => {
                    const softTarget =
                      row.code === 'MUSIC_COMPOSITION' ? 'target ~15–30' : 'target ~20–40';
                    return (
                      <li
                        key={row.code}
                        className="flex items-center justify-between gap-4 py-3 text-sm"
                      >
                        <span className="text-text">{row.nameEn}</span>
                        <span className="tabular-nums text-muted">
                          {row.approved}
                          <span className="ml-2 text-[11px] text-muted/70">{softTarget}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            <div className="mt-8 flex flex-wrap gap-3 text-sm">
              <Link to="/admin/filmmaking/pending" className="text-accent hover:underline">
                Review pending →
              </Link>
              <Link to="/admin/filmmaking/agent" className="text-muted hover:text-accent">
                Run agent
              </Link>
            </div>
          </>
        )}
      </div>
    </>
  );
}
