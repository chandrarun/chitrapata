import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import { apiGet, apiPatch } from '../../api/client.ts';
import { container } from '../../lib/layout.ts';
import { cn } from '../../lib/cn.ts';
import {
  SITE_CONFIG_QUERY_KEY,
  SITE_PAGES,
  storeSitePages,
  type SiteConfigResponse,
  type SitePageKey,
} from '../../lib/sitePages.ts';

const ADMIN_KEY = ['admin', 'site-config'];

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ADMIN_KEY,
    queryFn: () => apiGet<SiteConfigResponse>('/admin/site-config'),
    retry: 0,
  });

  const toggle = useMutation({
    mutationFn: ({ key, enabled }: { key: SitePageKey; enabled: boolean }) =>
      apiPatch<SiteConfigResponse>('/admin/site-config', { pages: { [key]: enabled } }),
    onSuccess: (res) => {
      storeSitePages(res.data.pages);
      qc.setQueryData(ADMIN_KEY, res);
      qc.setQueryData(SITE_CONFIG_QUERY_KEY, res);
    },
  });

  const pages = data?.data.pages;

  return (
    <>
      <Seo title="Configuration | Admin" path="/admin/settings" />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin" className="hover:text-accent">
            Admin
          </Link>{' '}
          / Configuration
        </p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Configuration</h1>
        <p className="mt-2 max-w-2xl text-muted">
          Choose which pages visitors can see. Turned-off pages are removed from the menus and blocked for
          visitors. You can still open them while signed in as admin. Home, Privacy and Terms are always on.
        </p>

        <div className="mt-8 max-w-2xl">
          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : isError || !pages ? (
            <EmptyState title="Could not load configuration" actionLabel="Try again" onAction={() => void refetch()} />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {SITE_PAGES.map((page) => {
                const enabled = pages[page.key];
                return (
                  <li key={page.key} className="flex items-center justify-between gap-4 px-4 py-4">
                    <div className="min-w-0">
                      <p className="font-medium">{page.label}</p>
                      <p className="text-sm text-muted">
                        {page.description} ·{' '}
                        <Link to={page.path} className="hover:text-accent">
                          {page.path}
                        </Link>
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`Show ${page.label} to visitors`}
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ key: page.key, enabled: !enabled })}
                      className={cn(
                        'relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60',
                        enabled ? 'bg-accent' : 'bg-surface-2 ring-1 ring-border',
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform',
                          enabled && 'translate-x-5',
                        )}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {toggle.isError ? (
            <p role="alert" className="mt-3 text-sm text-red-400">
              Could not save the change. Please try again.
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}
