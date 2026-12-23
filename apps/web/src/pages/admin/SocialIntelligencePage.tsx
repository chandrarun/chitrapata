import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { container } from '../../lib/layout.ts';
import { apiGet, apiPost } from '../../api/client.ts';

type Dash = {
  candidatesFound: number;
  verifiedOfficial: number;
  likelyOfficial: number;
  needsReview: number;
  unverified: number;
  rejected: number;
  inactive: number;
};

type AccountRow = {
  id: string;
  platform: string;
  handle: string | null;
  profileUrl: string;
  verificationStatus: string;
  confidenceScore: number | string | null;
  displayName: string | null;
  person: { id: string; slug: string; nameEn: string };
  _count: { evidence: number };
};

type AccountDetail = AccountRow & {
  evidence: {
    id: string;
    evidenceType: string;
    sourceType: string;
    sourceUrl: string | null;
    sourceName: string | null;
    evidenceDescription: string;
    evidenceStrength: number | string;
  }[];
  bio?: string | null;
  followersCount?: string | number | null;
};

const STATUSES = [
  'NEEDS_REVIEW',
  'UNVERIFIED',
  'LIKELY_OFFICIAL',
  'VERIFIED_OFFICIAL',
  'REJECTED',
  'INACTIVE',
] as const;

export default function SocialIntelligencePage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>('NEEDS_REVIEW');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const dash = useQuery({
    queryKey: ['admin', 'social', 'dashboard'],
    queryFn: () => apiGet<{ data: Dash }>('/admin/social/dashboard').then((r) => r.data),
  });

  const list = useQuery({
    queryKey: ['admin', 'social', 'accounts', status],
    queryFn: () =>
      apiGet<{ data: AccountRow[] }>(
        `/admin/social/accounts?status=${encodeURIComponent(status)}&pageSize=40`,
      ).then((r) => r.data),
  });

  const detail = useQuery({
    queryKey: ['admin', 'social', 'account', selectedId],
    queryFn: () =>
      apiGet<{ data: AccountDetail }>(`/admin/social/accounts/${selectedId}`).then((r) => r.data),
    enabled: Boolean(selectedId),
  });

  const [discoverMessage, setDiscoverMessage] = useState<string | null>(null);

  const action = useMutation({
    mutationFn: ({ id, path }: { id: string; path: string }) =>
      apiPost(`/admin/social/accounts/${id}/${path}`, { reason: `Admin ${path}`, reviewedBy: 'admin' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'social'] });
    },
  });

  const discover = useMutation({
    mutationFn: (personId: string) =>
      apiPost<{ data: unknown }>(`/admin/social/discovery/person/${personId}`, {}),
    onSuccess: () => {
      setDiscoverMessage('Discovery started — refresh the queue shortly.');
      void qc.invalidateQueries({ queryKey: ['admin', 'social'] });
    },
    onError: (err: Error) => {
      setDiscoverMessage(err.message || 'Discovery failed');
    },
  });

  const cards = useMemo(() => {
    const d = dash.data;
    if (!d) return [];
    return [
      ['Candidates', d.candidatesFound],
      ['Verified Official', d.verifiedOfficial],
      ['Likely Official', d.likelyOfficial],
      ['Needs Review', d.needsReview],
      ['Unverified', d.unverified],
      ['Rejected', d.rejected],
      ['Inactive', d.inactive],
    ] as const;
  }, [dash.data]);

  return (
    <>
      <Seo title="Social Intelligence | Admin" path="/admin/social" />
      <div className={`${container} py-10`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">
              <Link to="/admin" className="hover:text-accent">
                Admin
              </Link>{' '}
              · Agents · Social
            </p>
            <h1 className="mt-1 font-kannada text-3xl font-semibold">Social Agents</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Social Account Health and Social Discovery &amp; Reverify. Discovered accounts are never
              official until independent evidence supports verification.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 text-sm">
            <Link to="/admin/intelligence" className="text-muted hover:text-accent">
              Run Agents
            </Link>
            <Link to="/admin/agents" className="text-muted hover:text-accent">
              Agent Management
            </Link>
          </div>
        </div>

        {dash.isLoading ? (
          <div className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : (
          <ul className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
            {cards.map(([label, n]) => (
              <li key={label} className="rounded-xl border border-border bg-surface p-4">
                <p className="text-[11px] uppercase tracking-wider text-muted">{label}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{n}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section>
            <div className="flex flex-wrap gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setStatus(s);
                    setSelectedId(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    status === s ? 'bg-accent text-black' : 'bg-surface-2 text-muted hover:text-text'
                  }`}
                >
                  {s.replaceAll('_', ' ')}
                </button>
              ))}
            </div>
            <ul className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
              {list.isLoading ? (
                <li className="p-4">
                  <Skeleton className="h-16 w-full" />
                </li>
              ) : (list.data ?? []).length === 0 ? (
                <li className="p-6 text-sm text-muted">No accounts in this queue.</li>
              ) : (
                (list.data ?? []).map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(a.id)}
                      className={`flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-surface-2 ${
                        selectedId === a.id ? 'bg-surface-2' : ''
                      }`}
                    >
                      <span className="font-medium">{a.person.nameEn}</span>
                      <span className="text-xs text-muted">
                        {a.platform} · {a.handle ? `@${a.handle}` : a.profileUrl} · evidence{' '}
                        {a._count.evidence}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </section>

          <section className="rounded-xl border border-border bg-surface p-5">
            {!selectedId ? (
              <p className="text-sm text-muted">Select a candidate to review evidence.</p>
            ) : detail.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : detail.data ? (
              <div>
                <h2 className="text-xl font-semibold">{detail.data.person.nameEn}</h2>
                <p className="mt-1 text-sm text-muted">
                  {detail.data.platform}{' '}
                  <a
                    href={detail.data.profileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent hover:underline"
                  >
                    {detail.data.profileUrl}
                  </a>
                </p>
                <p className="mt-3 text-sm">
                  Status{' '}
                  <span className="font-medium text-accent">
                    {detail.data.verificationStatus}
                  </span>
                  {detail.data.confidenceScore != null ? (
                    <span className="text-muted">
                      {' '}
                      · confidence {Number(detail.data.confidenceScore)}
                    </span>
                  ) : null}
                </p>

                <h3 className="mt-6 text-sm font-semibold uppercase tracking-wider text-muted">
                  Evidence
                </h3>
                <ul className="mt-2 space-y-3">
                  {detail.data.evidence.map((e) => (
                    <li key={e.id} className="rounded-lg bg-surface-2 p-3 text-sm">
                      <p className="font-medium">
                        {e.evidenceType.replaceAll('_', ' ')}{' '}
                        <span className="text-xs text-muted">({e.sourceType})</span>
                      </p>
                      <p className="mt-1 text-muted">{e.evidenceDescription}</p>
                      {e.sourceUrl ? (
                        <a
                          href={e.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs text-accent hover:underline"
                        >
                          Open source
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={action.isPending}
                    onClick={() => action.mutate({ id: detail.data!.id, path: 'verify' })}
                    className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-black"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={action.isPending}
                    onClick={() => action.mutate({ id: detail.data!.id, path: 'reject' })}
                    className="rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={action.isPending}
                    onClick={() => action.mutate({ id: detail.data!.id, path: 'request-review' })}
                    className="rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    Request Review
                  </button>
                  <button
                    type="button"
                    disabled={action.isPending}
                    onClick={() =>
                      void apiPost(`/admin/social/reverify/account/${detail.data!.id}`, {}).then(() =>
                        qc.invalidateQueries({ queryKey: ['admin', 'social'] }),
                      )
                    }
                    className="rounded-lg border border-border px-3 py-2 text-sm"
                  >
                    Re-score
                  </button>
                  <button
                    type="button"
                    disabled={discover.isPending}
                    onClick={() => {
                      setDiscoverMessage(null);
                      discover.mutate(detail.data!.person.id);
                    }}
                    className="rounded-lg border border-accent px-3 py-2 text-sm font-medium text-accent"
                  >
                    {discover.isPending ? 'Discovering…' : 'Discover accounts'}
                  </button>
                </div>
                {discoverMessage ? (
                  <p
                    className={`mt-3 text-sm ${discover.isError ? 'text-red-700' : 'text-accent'}`}
                  >
                    {discoverMessage}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-muted">Account not found.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
