import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { container } from '../../lib/layout.ts';
import { apiGet, apiPost, ApiClientError } from '../../api/client.ts';
import { useAdminAgents, type ManagedAgentStatus } from '../../api/adminAgents.ts';
import { AGENT_IDS, agentLabel } from '../../lib/managedAgents.ts';
import { AgentDisabledNotice, AgentPanelHeader } from '../../components/admin/AgentPanel.tsx';

const AGENT = {
  MONTHLY: AGENT_IDS.CINEMA_MONTHLY,
  DAILY: AGENT_IDS.CINEMA_DAILY,
  NEWS: AGENT_IDS.NEWS,
  FULL_MOVIE: AGENT_IDS.FULL_MOVIE,
  FILMMAKING: AGENT_IDS.FILMMAKING,
  SOCIAL_HEALTH: AGENT_IDS.SOCIAL_HEALTH,
  SOCIAL_DISCOVERY: AGENT_IDS.SOCIAL_DISCOVERY,
  YOUTUBE_SCRAPER: AGENT_IDS.YOUTUBE_SCRAPER,
} as const;

type Dashboard = {
  latestRun: {
    id: string;
    status: string;
    targetMonth: number;
    targetYear: number;
    startedAt: string;
    candidatesFound: number;
    moviesCreated: number;
    moviesUpdated: number;
    conflictsDetected: number;
    updatesProposed: number;
    reportMarkdown?: string | null;
  } | null;
  summary: {
    moviesDiscovered: number;
    newMovies: number;
    updatedMovies: number;
    conflicts: number;
    needsReview: number;
    sourcesActive: number;
    releasedToday?: number;
    runningToday?: number;
    upcoming?: number;
  };
};

type AIUpdate = {
  id: string;
  entityType: string;
  entityId: string;
  field: string;
  currentValue: string | null;
  proposedValue: string | null;
  reason: string | null;
  confidenceScore: number | null;
  status: string;
  reviewAction?: 'UPDATE_EXISTING' | 'CREATE_NEW_RECORD';
  reviewActionLabel?: string;
  evidenceSources?: string[];
  releaseDateSourceNote?: string | null;
  movie?: {
    id: string;
    slug: string;
    titleEn: string;
    titleKn?: string | null;
    publicationStatus?: string;
    releaseDate?: string | null;
    tmdbId?: number | null;
  } | null;
  evidence?: {
    id: string;
    sourceUrl: string | null;
    evidenceText: string | null;
    source?: { name: string; type: string } | null;
  }[];
};

type PendingTrailer = {
  id: string;
  titleEn: string;
  url: string;
  thumbnailUrl: string | null;
  channelTitle: string | null;
  reviewNote: string | null;
  discoveredAt: string | null;
  movie: { slug: string; titleEn: string; year: number | null; publicationStatus: string } | null;
};

type PendingCatalogueMovie = {
  id: string;
  slug: string;
  titleEn: string;
  year?: number | null;
  releaseDate?: string | null;
  reviewActionLabel?: string;
  discoverySources?: string[];
  releaseDateSources?: string[];
  tmdbId?: number | null;
};

type Conflict = {
  id: string;
  entityType: string;
  entityId: string;
  field: string;
  values: unknown;
  severity: string;
  status: string;
};

type Source = {
  id: string;
  name: string;
  type: string;
  priority: number;
  reliabilityScore: number;
  official: boolean;
  verified: boolean;
  active: boolean;
  lastCheckedAt: string | null;
  lastFailureAt: string | null;
};

type NewsStats = {
  curated: number;
  demo: number;
  linkedMovie: number;
  lastArticle: {
    id: string;
    slug: string;
    headlineEn: string;
    publishedAt: string;
    createdAt: string;
    source: { name: string } | null;
  } | null;
};

type NewsRunResult = {
  ok: boolean;
  data: {
    stats: {
      sourcesCollected: number;
      fetched: number;
      extracted: number;
      linkedMovie: number;
      linkedPerson: number;
      duplicates: number;
      rejectedSource: number;
      created: number;
      updated: number;
      errors: string[];
    };
    sample: { title: string; action: string }[];
  };
};

type FullMovieRunResult = {
  ok: boolean;
  data: {
    stats: {
      found: number;
      missing: number;
      failed: number;
      written: number;
      skippedRejected: number;
      skippedExisting: number;
      stoppedForQuota: boolean;
      errors: string[];
    };
    sampleHits: { title: string; year: number | null; videoId: string; hitTitle: string; score: number }[];
    sampleMissing: { title: string; year: number | null }[];
  };
};

type YoutubeScraperStartResult = {
  ok: boolean;
  data: {
    runId: string;
    status: string;
    year: number;
    dryRun: boolean;
    total: number | null;
  };
};

type YoutubeScraperStatus = {
  runId: string;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'stopped';
  year: number | null;
  dryRun: boolean;
  index: number;
  total: number;
  currentMovie: { id: string; titleEn: string; year: number | null } | null;
  phase: string;
  recentOutcomes: {
    movie: string;
    year: number | null;
    outcome: string;
    reason?: string;
    videoId?: string;
  }[];
  counters: Record<string, number>;
  report?: {
    verified?: number;
    written?: number;
    rejected?: number;
    processed?: number;
    missing?: number;
    blocked?: number;
    failed?: number;
    stopped?: boolean;
    samplesVerified?: { movie: string; hitTitle?: string; videoId?: string }[];
    samplesRejected?: { movie: string; hitTitle?: string; videoId?: string }[];
  } | null;
  error?: string | null;
};

type NewsAgentStatus = {
  enabled: boolean;
  running: boolean;
  intervalMinutes: number | null;
  lastRunStatus: string | null;
  lastRunAt: string | null;
  lastRunCompletedAt: string | null;
  nextRunAt: string | null;
  activeRunId: string | null;
  configError: string | null;
};

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export default function IntelligenceCenterPage({ embedded = false }: { embedded?: boolean } = {}) {
  const qc = useQueryClient();
  const [newsLimit, setNewsLimit] = useState(25);
  const [newsDryRun, setNewsDryRun] = useState(false);
  const [newsResult, setNewsResult] = useState<NewsRunResult['data'] | null>(null);
  const [fullMovieDryRun, setFullMovieDryRun] = useState(false);
  const [fullMovieAll, setFullMovieAll] = useState(true);
  const [fullMovieLimit, setFullMovieLimit] = useState(50);
  const [fullMovieYear, setFullMovieYear] = useState('');
  const [fullMovieResult, setFullMovieResult] = useState<FullMovieRunResult['data'] | null>(null);
  const [scraperDryRun, setScraperDryRun] = useState(false);
  const [scraperLimit, setScraperLimit] = useState('');
  const [scraperYear, setScraperYear] = useState('');
  const [scraperLive, setScraperLive] = useState(false);
  const [scraperStatus, setScraperStatus] = useState<YoutubeScraperStatus | null>(null);
  const [scraperStartError, setScraperStartError] = useState<string | null>(null);

  const agentsQuery = useAdminAgents();
  const agentsById = useMemo(() => {
    const map = new Map<string, ManagedAgentStatus>();
    for (const a of agentsQuery.data ?? []) map.set(a.agentId, a);
    return map;
  }, [agentsQuery.data]);
  const agentsReady = agentsQuery.isSuccess;
  const agentMeta = (id: string) => agentsById.get(id);
  const agentOn = (id: string) => Boolean(agentMeta(id)?.enabled);
  const agentName = (id: string) => agentLabel(id, agentMeta(id)?.name);

  const newsOn = agentOn(AGENT.NEWS);
  const dailyOn = agentOn(AGENT.DAILY);
  const monthlyOn = agentOn(AGENT.MONTHLY);
  const fullMovieOn = agentOn(AGENT.FULL_MOVIE);
  const scraperOn = agentOn(AGENT.YOUTUBE_SCRAPER);
  const filmmakingOn = agentOn(AGENT.FILMMAKING);
  const socialHealthOn = agentOn(AGENT.SOCIAL_HEALTH);
  const socialDiscoveryOn = agentOn(AGENT.SOCIAL_DISCOVERY);
  const socialOn = socialHealthOn || socialDiscoveryOn;

  const dash = useQuery({
    queryKey: ['intel-dashboard'],
    queryFn: () => apiGet<{ data: Dashboard }>('/intelligence/dashboard').then((r) => r.data),
    enabled: monthlyOn,
  });

  const updates = useQuery({
    queryKey: ['intel-updates'],
    queryFn: () =>
      apiGet<{ data: AIUpdate[] }>('/intelligence/updates?status=PENDING').then((r) => r.data),
  });

  const conflicts = useQuery({
    queryKey: ['intel-conflicts'],
    queryFn: () => apiGet<{ data: Conflict[] }>('/intelligence/conflicts').then((r) => r.data),
  });

  const sources = useQuery({
    queryKey: ['intel-sources'],
    queryFn: () => apiGet<{ data: Source[] }>('/intelligence/sources').then((r) => r.data),
    enabled: monthlyOn,
  });

  const runs = useQuery({
    queryKey: ['intel-runs'],
    queryFn: () =>
      apiGet<{ data: Dashboard['latestRun'][] }>('/intelligence/runs').then((r) => r.data),
    enabled: monthlyOn,
  });

  const newsStats = useQuery({
    queryKey: ['intel-news-stats'],
    queryFn: () => apiGet<{ data: NewsStats }>('/intelligence/news/stats').then((r) => r.data),
    enabled: newsOn,
  });

  const newsAgentStatus = useQuery({
    queryKey: ['admin-news-agent-status'],
    queryFn: () =>
      apiGet<{ data: NewsAgentStatus }>('/admin/news-agent/status?limit=5').then((r) => r.data),
    enabled: newsOn,
    refetchInterval: (q) => (q.state.data?.running ? 3000 : 30_000),
  });

  const pendingMovies = useQuery({
    queryKey: ['admin-movies-pending-preview'],
    queryFn: () =>
      apiGet<{ data: PendingCatalogueMovie[]; pagination?: { total: number } }>(
        '/admin/movies?publicationStatus=PENDING_REVIEW&pageSize=12',
      ),
  });

  const pendingTrailers = useQuery({
    queryKey: ['admin-trailers-pending'],
    queryFn: () => apiGet<{ data: PendingTrailer[]; total: number }>('/admin/trailers/pending'),
  });

  const reviewTrailer = useMutation({
    mutationFn: (args: { id: string; decision: 'approve' | 'reject' }) =>
      apiPost(`/admin/trailers/${args.id}/${args.decision}`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-trailers-pending'] }),
  });

  const approveAllTrailers = useMutation({
    mutationFn: () => apiPost<{ data: { approved: number } }>('/admin/trailers/approve-all', {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-trailers-pending'] }),
  });

  const runMutation = useMutation({
    mutationFn: () => apiPost('/intelligence/run', { runType: 'RUN_CURRENT_MONTH' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['intel-dashboard'] });
      void qc.invalidateQueries({ queryKey: ['intel-runs'] });
      void qc.invalidateQueries({ queryKey: ['intel-updates'] });
      void qc.invalidateQueries({ queryKey: ['intel-conflicts'] });
      void qc.invalidateQueries({ queryKey: ['admin-movies-pending-preview'] });
    },
  });

  const dailyMutation = useMutation({
    mutationFn: () => apiPost('/intelligence/run/daily', { phase: 'DAILY_RECONCILIATION' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['intel-dashboard'] });
      void qc.invalidateQueries({ queryKey: ['intel-runs'] });
      void qc.invalidateQueries({ queryKey: ['admin-movies-pending-preview'] });
      void qc.invalidateQueries({ queryKey: ['intel-updates'] });
      void qc.invalidateQueries({ queryKey: ['admin-trailers-pending'] });
    },
  });

  const newsMutation = useMutation({
    mutationFn: () =>
      apiPost<NewsRunResult>('/intelligence/run/news', {
        dryRun: newsDryRun,
        limit: newsLimit,
      }),
    onSuccess: (res) => {
      setNewsResult(res.data);
      void qc.invalidateQueries({ queryKey: ['intel-news-stats'] });
      void qc.invalidateQueries({ queryKey: ['admin-news-agent-status'] });
      void qc.invalidateQueries({ queryKey: ['admin-movies-pending-preview'] });
      void qc.invalidateQueries({ queryKey: ['intel-updates'] });
      void qc.invalidateQueries({ queryKey: ['news'] });
    },
  });

  const fullMovieMutation = useMutation({
    mutationFn: () =>
      apiPost<FullMovieRunResult>('/intelligence/run/full-movies', {
        dryRun: fullMovieDryRun,
        missingOnly: true,
        limit: fullMovieAll ? null : fullMovieLimit,
        year: fullMovieYear.trim() ? Number(fullMovieYear) : null,
      }),
    onSuccess: (res) => {
      setFullMovieResult(res.data);
    },
  });

  const scraperMutation = useMutation({
    mutationFn: () => {
      const year = Number(scraperYear.trim());
      if (!Number.isFinite(year) || year < 1934 || year > 2100) {
        return Promise.reject(new Error('Catalogue year is required (1934–2100)'));
      }
      const limitRaw = scraperLimit.trim();
      const limit = limitRaw ? Number(limitRaw) : null;
      return apiPost<YoutubeScraperStartResult>('/intelligence/run/youtube-scraper', {
        dryRun: scraperDryRun,
        missingOnly: true,
        limit: limit != null && Number.isFinite(limit) && limit > 0 ? limit : null,
        year,
      });
    },
    onSuccess: () => {
      setScraperStartError(null);
      setScraperLive(true);
    },
    onError: (err: Error) => {
      setScraperStartError(err.message || 'Failed to start scraper');
    },
  });

  const scraperStopMutation = useMutation({
    mutationFn: () => apiPost('/intelligence/youtube-scraper/stop', {}),
  });

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const el = document.getElementById(hash);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [agentsReady]);

  useEffect(() => {
    if (!scraperLive || !scraperOn) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await apiGet<{ data: YoutubeScraperStatus }>('/intelligence/youtube-scraper/status');
        if (cancelled) return;
        setScraperStatus(res.data);
        if (res.data.status !== 'running') {
          setScraperLive(false);
        }
      } catch {
        /* keep polling briefly */
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [scraperLive, scraperOn]);

  const approve = useMutation({
    mutationFn: (id: string) => apiPost(`/intelligence/updates/${id}/approve`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['intel-updates'] }),
  });

  const approveAllUpdates = useMutation({
    mutationFn: () =>
      apiPost<{ data: { approved: number } }>('/intelligence/updates/approve-all', {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['intel-updates'] }),
  });

  const reject = useMutation({
    mutationFn: (id: string) => apiPost(`/intelligence/updates/${id}/reject`, {}),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['intel-updates'] }),
  });

  const resolveConflict = useMutation({
    mutationFn: (id: string) =>
      apiPost(`/intelligence/conflicts/${id}/resolve`, {
        resolution: 'Editorial dismissal / deferred',
        dismiss: true,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['intel-conflicts'] }),
  });

  const s = dash.data?.summary;
  const latest = dash.data?.latestRun;
  const ns = newsStats.data;
  const nas = newsAgentStatus.data;
  const pendingMovieCount = pendingMovies.data?.pagination?.total ?? 0;
  const pendingMovieRows = pendingMovies.data?.data ?? [];
  const needsReviewCount = (updates.data ?? []).length;

  return (
    <>
      {embedded ? null : <Seo title="Agentic | ಚಿತ್ರಪಟ" path="/admin/agentic" />}
      <div className={`${container} ${embedded ? 'pb-10' : 'py-10'}`}>
        {embedded ? null : (
          <header className="border-b border-border/60 pb-8">
            <p className="text-xs uppercase tracking-wider text-muted">
              <Link to="/admin" className="hover:text-accent">
                Admin
              </Link>{' '}
              · Agentic
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight md:text-4xl">
              Agentic
            </h1>
          </header>
        )}

        {agentsQuery.isLoading ? (
          <p className="mt-6 text-sm text-muted">Loading agent configuration…</p>
        ) : null}
        {agentsQuery.isError ? (
          <p className="mt-6 text-sm text-red-700">
            Could not load agent status. Run controls stay hidden until this
            succeeds.{' '}
            <button
              type="button"
              className="text-accent underline"
              onClick={() => void agentsQuery.refetch()}
            >
              Retry
            </button>
          </p>
        ) : null}

        {/* ── Daily agents ──────────────────────────────────────────── */}
        <section className="mt-10 border-b border-border/60 pb-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-accent">Daily agents</p>
              <h2 className="mt-1 font-display text-xl font-semibold">Movies, trailers & news</h2>
              <p className="mt-1 max-w-xl text-sm text-muted">
                {agentName(AGENT.DAILY)} adds new films with cast, crew and trailers;{' '}
                {agentName(AGENT.NEWS)} collects news. Approve what they find below.
              </p>
            </div>
            <dl className="flex flex-wrap gap-6 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Pending movies</dt>
                <dd className="mt-0.5 font-display text-2xl tabular-nums">
                  <Link to="/admin?status=PENDING_REVIEW" className="text-accent hover:underline">
                    {pendingMovies.isLoading ? '…' : pendingMovieCount}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Needs review</dt>
                <dd className="mt-0.5 font-display text-2xl tabular-nums">{needsReviewCount}</dd>
              </div>
            </dl>
          </div>

          {!agentsReady ? null : newsOn ? (
            <>
              <div className="mt-8 rounded-xl border border-border/60 bg-surface/30 px-4 py-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <AgentPanelHeader agentId={AGENT.NEWS} agent={agentMeta(AGENT.NEWS)} />
                  <Link to="/news" className="text-sm text-accent hover:underline">
                    View public news →
                  </Link>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm">
                  {[
                    [
                      'Status',
                      nas?.running
                        ? 'Running'
                        : nas?.configError
                          ? 'Misconfigured'
                          : nas?.enabled
                            ? 'Idle'
                            : 'Disabled',
                    ],
                    ['Last run', nas?.lastRunStatus ?? '—'],
                    [
                      'Last at',
                      nas?.lastRunAt
                        ? new Date(nas.lastRunAt).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : '—',
                    ],
                    [
                      'Next',
                      nas?.nextRunAt
                        ? new Date(nas.nextRunAt).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : nas?.intervalMinutes != null
                          ? `every ${nas.intervalMinutes}m`
                          : '—',
                    ],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="border border-border/50 px-3 py-2">
                      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
                      <dd className="mt-0.5 truncate tabular-nums text-text">{value}</dd>
                    </div>
                  ))}
                </dl>
                {nas?.configError ? (
                  <p className="mt-2 text-sm text-red-700">{nas.configError}</p>
                ) : null}
                {nas?.running && nas.activeRunId ? (
                  <p className="mt-2 text-xs text-muted">Active run {nas.activeRunId}</p>
                ) : null}
              </div>

              <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
                {[
                  ['Curated articles', ns?.curated ?? '—'],
                  ['Linked to movies', ns?.linkedMovie ?? '—'],
                  ['Demo leftovers', ns?.demo ?? '—'],
                  [
                    'Last ingest',
                    ns?.lastArticle
                      ? new Date(ns.lastArticle.createdAt).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : '—',
                  ],
                ].map(([label, value]) => (
                  <div key={String(label)}>
                    <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
                    <dd className="mt-1 font-display text-2xl tabular-nums sm:text-3xl">{value}</dd>
                  </div>
                ))}
              </dl>

              {ns?.lastArticle ? (
                <p className="mt-4 truncate text-sm text-muted">
                  Latest:{' '}
                  <Link to={`/news/${ns.lastArticle.slug}`} className="text-text hover:text-accent">
                    {ns.lastArticle.headlineEn}
                  </Link>
                  {ns.lastArticle.source?.name ? ` · ${ns.lastArticle.source.name}` : ''}
                </p>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-muted">
                  Limit
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={newsLimit}
                    onChange={(e) => setNewsLimit(Number(e.target.value) || 25)}
                    className="w-20 border border-border bg-surface px-2 py-1.5 text-text"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    checked={newsDryRun}
                    onChange={(e) => setNewsDryRun(e.target.checked)}
                    className="accent-accent"
                  />
                  Dry run (no save)
                </label>
                <button
                  type="button"
                  onClick={() => newsMutation.mutate()}
                  disabled={newsMutation.isPending}
                  className="bg-accent px-5 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
                >
                  {newsMutation.isPending
                    ? 'Ingesting…'
                    : newsDryRun
                      ? 'Preview news run'
                      : 'Run News Agent'}
                </button>
                {newsMutation.isError ? (
                  <span className="text-sm text-red-700">
                    {newsMutation.error instanceof ApiClientError && newsMutation.error.status === 409
                      ? 'News agent is already running (or a prior run still holds the lock). Wait or clear the stuck lock, then retry.'
                      : newsMutation.error instanceof ApiClientError
                        ? newsMutation.error.message
                        : 'News run failed — check API logs'}
                  </span>
                ) : null}
                {newsMutation.isSuccess && newsResult ? (
                  <span className="text-sm text-accent">
                    Created {newsResult.stats.created} · updated {newsResult.stats.updated} ·
                    duplicates {newsResult.stats.duplicates}
                  </span>
                ) : null}
              </div>

              {newsResult ? (
                <div className="mt-6 grid gap-6 lg:grid-cols-2">
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    {(
                      [
                        ['Sources', newsResult.stats.sourcesCollected],
                        ['Fetched', newsResult.stats.fetched],
                        ['Extracted', newsResult.stats.extracted],
                        ['Movie links', newsResult.stats.linkedMovie],
                        ['Person links', newsResult.stats.linkedPerson],
                        ['Rejected sources', newsResult.stats.rejectedSource],
                      ] as const
                    ).map(([label, value]) => (
                      <div key={label} className="border border-border/50 px-3 py-2">
                        <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
                        <dd className="mt-0.5 tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-muted">
                    {newsResult.sample.map((row, i) => (
                      <li key={`${row.action}-${i}`} className="truncate">
                        <span className="text-accent">[{row.action}]</span> {row.title}
                      </li>
                    ))}
                    {newsResult.stats.errors.map((err, i) => (
                      <li key={`err-${i}`} className="text-red-700">
                        ! {err}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : agentsReady ? (
            <div className="mt-8">
              <AgentDisabledNotice agentId={AGENT.NEWS} agent={agentMeta(AGENT.NEWS)} />
            </div>
          ) : null}

          {!agentsReady ? null : dailyOn ? (
            <div className="mt-8 rounded-xl border border-border/60 bg-surface/30 px-4 py-4">
              <AgentPanelHeader agentId={AGENT.DAILY} agent={agentMeta(AGENT.DAILY)} />
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => dailyMutation.mutate()}
                  disabled={dailyMutation.isPending}
                  className="shrink-0 border border-text px-5 py-2.5 text-sm font-medium text-text transition hover:bg-surface-2 disabled:opacity-50"
                >
                  {dailyMutation.isPending ? 'Running…' : `Run ${agentName(AGENT.DAILY)}`}
                </button>
                {dailyMutation.isError ? (
                  <span className="text-sm text-red-700">Daily agent run failed — check API logs</span>
                ) : null}
                {dailyMutation.isSuccess ? (
                  <span className="text-sm text-accent">Daily agent run accepted</span>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mt-8">
              <AgentDisabledNotice agentId={AGENT.DAILY} agent={agentMeta(AGENT.DAILY)} />
            </div>
          )}

          <div className="mt-8 border-t border-border/50 pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold">Pending catalogue movies</h3>
                <p className="mt-1 text-sm text-muted">
                  Each row is a specific movie. Action is{' '}
                  <span className="font-medium text-text">Create new catalogue record</span> (not an
                  update). Release dates: <span className="font-medium text-text">TMDB</span>{' '}
                  primary, <span className="font-medium text-text">Times of India Kannada</span>{' '}
                  second source.
                </p>
              </div>
              <Link
                to="/admin?status=PENDING_REVIEW"
                className="border border-accent px-4 py-2 text-sm font-medium text-accent hover:bg-accent hover:text-[#14241c]"
              >
                Review {pendingMovieCount} pending →
              </Link>
            </div>
            {pendingMovies.isLoading ? (
              <p className="mt-4 text-sm text-muted">Loading pending movies…</p>
            ) : pendingMovieRows.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No pending catalogue creates.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border/50 rounded-xl border border-border/60">
                {pendingMovieRows.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-wider text-muted">Movie</p>
                      <Link
                        to={`/admin/movies/${m.slug}`}
                        className="font-medium text-text hover:text-accent"
                      >
                        {m.titleEn}
                      </Link>
                      <p className="mt-1 text-xs text-muted">
                        {m.year ? `${m.year}` : 'Year TBA'}
                        {m.releaseDate
                          ? ` · ${new Date(m.releaseDate).toLocaleDateString(undefined, {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              timeZone: 'UTC',
                            })}`
                          : ''}
                      </p>
                      <p className="mt-1 text-xs">
                        <span className="text-muted">Action:</span>{' '}
                        <span className="font-semibold text-accent">
                          {m.reviewActionLabel ?? 'Create new catalogue record'}
                        </span>
                      </p>
                    </div>
                    <Link
                      to="/admin?status=PENDING_REVIEW"
                      className="shrink-0 text-xs text-accent hover:underline"
                    >
                      Review create →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-8 border-t border-border/50 pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-semibold">
                  Pending trailers
                  {pendingTrailers.data?.total ? (
                    <span className="ml-2 text-sm font-normal text-muted">
                      ({pendingTrailers.data.total})
                    </span>
                  ) : null}
                </h3>
                <p className="mt-1 max-w-xl text-sm text-muted">
                  YouTube trailers found by {agentName(AGENT.DAILY)}. They appear on the movie page
                  only after you approve them.
                </p>
              </div>
              {(pendingTrailers.data?.total ?? 0) > 0 ? (
                <button
                  type="button"
                  disabled={approveAllTrailers.isPending}
                  onClick={() => {
                    const n = pendingTrailers.data?.total ?? 0;
                    if (window.confirm(`Approve all ${n} pending trailer${n === 1 ? '' : 's'}?`)) {
                      approveAllTrailers.mutate();
                    }
                  }}
                  className="border border-accent px-4 py-2 text-sm font-medium text-accent hover:bg-accent hover:text-[#14241c] disabled:opacity-50"
                >
                  {approveAllTrailers.isPending ? 'Approving…' : 'Approve all trailers'}
                </button>
              ) : null}
            </div>
            {pendingTrailers.isLoading ? (
              <p className="mt-4 text-sm text-muted">Loading pending trailers…</p>
            ) : (pendingTrailers.data?.data ?? []).length === 0 ? (
              <p className="mt-4 text-sm text-muted">No trailers waiting for review.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border/50 rounded-xl border border-border/60">
                {(pendingTrailers.data?.data ?? []).map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-4 px-4 py-3 text-sm">
                    <a href={v.url} target="_blank" rel="noreferrer" className="shrink-0">
                      {v.thumbnailUrl ? (
                        <img
                          src={v.thumbnailUrl}
                          alt=""
                          loading="lazy"
                          className="h-16 w-28 rounded object-cover"
                        />
                      ) : (
                        <span className="flex h-16 w-28 items-center justify-center rounded bg-surface-2 text-xs text-muted">
                          YouTube
                        </span>
                      )}
                    </a>
                    <div className="min-w-0 flex-1">
                      {v.movie ? (
                        <Link
                          to={`/admin/movies/${v.movie.slug}`}
                          className="font-medium text-text hover:text-accent"
                        >
                          {v.movie.titleEn}
                          {v.movie.year ? ` (${v.movie.year})` : ''}
                        </Link>
                      ) : (
                        <span className="font-medium text-text">Unlinked video</span>
                      )}
                      <a
                        href={v.url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 block truncate text-xs text-muted hover:text-accent"
                      >
                        {v.titleEn}
                        {v.channelTitle ? ` · ${v.channelTitle}` : ''}
                      </a>
                      {v.reviewNote ? (
                        <p className="mt-0.5 text-[11px] text-muted">{v.reviewNote}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        disabled={reviewTrailer.isPending}
                        onClick={() => reviewTrailer.mutate({ id: v.id, decision: 'approve' })}
                        className="bg-accent px-3 py-1.5 text-xs font-semibold text-[#14241c] hover:bg-accent-soft disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={reviewTrailer.isPending}
                        onClick={() => reviewTrailer.mutate({ id: v.id, decision: 'reject' })}
                        className="border border-border px-3 py-1.5 text-xs text-muted hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Needs Review stays in Daily ops flow — rendered next as continuation */}
        <section className="border-b border-border/60 pb-10">
          <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
            <div>
              <h2 className="font-display text-lg font-semibold">Needs Review</h2>
              <p className="mt-1 max-w-xl text-sm text-muted">
                Field proposals for movies that already exist. Action is always{' '}
                <span className="font-medium text-text">Update existing movie</span> (not create).
              </p>
            </div>
            {(updates.data ?? []).length > 0 ? (
              <button
                type="button"
                disabled={approveAllUpdates.isPending || approve.isPending || reject.isPending}
                className="border border-ink px-4 py-2 text-sm hover:bg-ink hover:text-canvas disabled:opacity-50"
                onClick={() => {
                  const n = (updates.data ?? []).length;
                  if (
                    !window.confirm(
                      `Approve all ${n} pending update proposal${n === 1 ? '' : 's'} for existing movies?`,
                    )
                  ) {
                    return;
                  }
                  approveAllUpdates.mutate();
                }}
              >
                {approveAllUpdates.isPending ? 'Approving…' : 'Approve all updates'}
              </button>
            ) : null}
          </div>
          <div className="mt-4 divide-y divide-border/50">
            {(updates.data ?? []).length === 0 && (
              <p className="py-6 text-sm text-muted">No pending update proposals.</p>
            )}
            {(updates.data ?? []).map((u) => {
              const isRelease =
                u.field === 'releaseDate' || u.field === 'verifiedReleaseDate';
              const movieTitle =
                u.movie?.titleEn ??
                (u.entityType === 'Movie' ? `Movie ${u.entityId.slice(0, 8)}…` : null);
              return (
              <article key={u.id} className="grid gap-4 py-6 md:grid-cols-[1fr_auto]">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted">Movie</p>
                  <p className="mt-0.5 font-display text-base font-semibold text-text">
                    {u.movie?.slug ? (
                      <Link
                        to={`/admin/movies/${u.movie.slug}`}
                        className="hover:text-accent"
                      >
                        {movieTitle}
                      </Link>
                    ) : (
                      movieTitle ?? `${u.entityType} · ${u.entityId}`
                    )}
                  </p>
                  <p className="mt-2 text-xs">
                    <span className="text-muted">Action:</span>{' '}
                    <span className="font-semibold text-accent">
                      {u.reviewActionLabel ?? 'Update existing movie'}
                    </span>
                    <span className="text-muted"> · field </span>
                    <span className="font-medium text-text">{u.field}</span>
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted">Current</p>
                      <p className="mt-1 text-sm">{u.currentValue ?? '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted">Proposed</p>
                      <p className="mt-1 text-sm font-medium">{u.proposedValue ?? '—'}</p>
                    </div>
                  </div>
                  {isRelease ? (
                    <p className="mt-3 text-xs text-muted">
                      {u.releaseDateSourceNote ??
                        'Release date evidence: TMDB (primary), Times of India Kannada (second source).'}
                      {(u.evidenceSources?.length ?? 0) > 0
                        ? ` Seen: ${u.evidenceSources!.join(', ')}.`
                        : ''}
                    </p>
                  ) : null}
                  {u.reason && <p className="mt-3 text-sm text-muted">{u.reason}</p>}
                  {u.evidence && u.evidence.length > 0 && (
                    <ul className="mt-3 space-y-1 text-sm">
                      {u.evidence.map((e) => (
                        <li key={e.id}>
                          {e.source?.name ? (
                            <span className="text-muted">{e.source.name}: </span>
                          ) : null}
                          {e.sourceUrl ? (
                            <a
                              href={e.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-accent underline-offset-2 hover:underline"
                            >
                              View evidence source
                            </a>
                          ) : (
                            e.evidenceText
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    className="border border-ink px-4 py-2 text-sm hover:bg-ink hover:text-canvas disabled:opacity-50"
                    disabled={approve.isPending || approveAllUpdates.isPending}
                    onClick={() => approve.mutate(u.id)}
                  >
                    Approve update
                  </button>
                  <button
                    type="button"
                    className="border border-border px-4 py-2 text-sm text-muted hover:border-ink hover:text-ink disabled:opacity-50"
                    disabled={reject.isPending || approveAllUpdates.isPending}
                    onClick={() => reject.mutate(u.id)}
                  >
                    Reject update
                  </button>
                </div>
              </article>
              );
            })}
          </div>
        </section>

        <section className="mt-6 border-b border-border/60 pb-10">
          <h2 className="font-display text-lg font-semibold">Conflicts</h2>
          <div className="mt-4 divide-y divide-border/50">
            {(conflicts.data ?? []).length === 0 && (
              <p className="py-6 text-sm text-muted">No open conflicts.</p>
            )}
            {(conflicts.data ?? []).map((c) => (
              <article key={c.id} className="flex flex-wrap items-start justify-between gap-4 py-5">
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted">
                    {c.severity} · {c.field}
                  </p>
                  <pre className="mt-2 max-w-xl overflow-auto text-xs text-muted">
                    {JSON.stringify(c.values, null, 2)}
                  </pre>
                </div>
                <button
                  type="button"
                  className="border border-border px-4 py-2 text-sm"
                  onClick={() => resolveConflict.mutate(c.id)}
                >
                  Dismiss
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* ── Catalogue agents ────────────────────────────────────── */}
        <section className="mt-10 border-b border-border/60 pb-10">
          <div className="mb-8">
            <p className="text-xs uppercase tracking-wider text-accent">Catalogue agents</p>
            <h2 className="mt-1 font-display text-xl font-semibold">Discovery & full movies</h2>
            <p className="mt-1 max-w-xl text-sm text-muted">
              {agentName(AGENT.MONTHLY)}, {agentName(AGENT.FULL_MOVIE)} (primary YouTube path), and{' '}
              {agentName(AGENT.YOUTUBE_SCRAPER)}.
            </p>
          </div>

          {!agentsReady ? null : monthlyOn ? (
          <div className="rounded-xl border border-border/60 bg-surface/30 px-4 py-4">
            <AgentPanelHeader agentId={AGENT.MONTHLY} agent={agentMeta(AGENT.MONTHLY)} />
            <div className="mt-4 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => runMutation.mutate()}
              disabled={runMutation.isPending}
              className="bg-accent px-5 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
            >
              {runMutation.isPending ? 'Running…' : `Run ${agentName(AGENT.MONTHLY)}`}
            </button>
            {runMutation.isError ? (
              <span className="text-sm text-red-700">Monthly agent run failed — check API logs</span>
            ) : null}
            {runMutation.isSuccess ? (
              <span className="text-sm text-accent">Monthly agent run accepted</span>
            ) : null}
            </div>
          </div>
          ) : (
            <AgentDisabledNotice agentId={AGENT.MONTHLY} agent={agentMeta(AGENT.MONTHLY)} />
          )}

          {!agentsReady ? null : fullMovieOn ? (
          <>
          <div className="mt-10 rounded-xl border border-border/60 bg-surface/30 px-4 py-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <AgentPanelHeader agentId={AGENT.FULL_MOVIE} agent={agentMeta(AGENT.FULL_MOVIE)} />
              <Link to="/admin" className="text-sm text-accent hover:underline">
                Review movies →
              </Link>
            </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={fullMovieAll}
                onChange={(e) => setFullMovieAll(e.target.checked)}
                className="accent-accent"
              />
              All missing movies
            </label>
            {!fullMovieAll ? (
              <label className="flex items-center gap-2 text-sm text-muted">
                Limit
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={fullMovieLimit}
                  onChange={(e) => setFullMovieLimit(Number(e.target.value) || 50)}
                  className="w-24 border border-border bg-surface px-2 py-1.5 text-text"
                />
              </label>
            ) : null}
            <label className="flex items-center gap-2 text-sm text-muted">
              Year
              <input
                type="number"
                min={1934}
                max={2100}
                placeholder="Any"
                value={fullMovieYear}
                onChange={(e) => setFullMovieYear(e.target.value)}
                className="w-24 border border-border bg-surface px-2 py-1.5 text-text"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={fullMovieDryRun}
                onChange={(e) => setFullMovieDryRun(e.target.checked)}
                className="accent-accent"
              />
              Dry run (no save)
            </label>
            <button
              type="button"
              onClick={() => {
                if (
                  !fullMovieDryRun &&
                  fullMovieAll &&
                  !window.confirm(
                    'Run Full Movie Finder for all movies missing a full-movie link? This can take a long time and use YouTube API quota.',
                  )
                ) {
                  return;
                }
                fullMovieMutation.mutate();
              }}
              disabled={fullMovieMutation.isPending}
              className="bg-accent px-5 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
            >
              {fullMovieMutation.isPending
                ? 'Searching…'
                : fullMovieDryRun
                  ? 'Preview full movie run'
                  : fullMovieAll
                    ? 'Run for all movies'
                    : 'Run Full Movie Finder'}
            </button>
            {fullMovieMutation.isError ? (
              <span className="text-sm text-red-700">Full movie run failed — check API logs / YouTube keys</span>
            ) : null}
            {fullMovieMutation.isSuccess && fullMovieResult ? (
              <span className="text-sm text-accent">
                Written {fullMovieResult.stats.written} · found {fullMovieResult.stats.found} · no hit{' '}
                {fullMovieResult.stats.missing}
                {fullMovieResult.stats.stoppedForQuota ? ' · stopped (quota)' : ''}
              </span>
            ) : null}
          </div>

          {fullMovieResult ? (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                {(
                  [
                    ['Found', fullMovieResult.stats.found],
                    ['Written (PENDING)', fullMovieResult.stats.written],
                    ['No hit', fullMovieResult.stats.missing],
                    ['Failed', fullMovieResult.stats.failed],
                    ['Skipped rejected', fullMovieResult.stats.skippedRejected],
                    ['Skipped existing', fullMovieResult.stats.skippedExisting],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="border border-border/50 px-3 py-2">
                    <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
                    <dd className="mt-0.5 tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-muted">
                {fullMovieResult.sampleHits.map((row, i) => (
                  <li key={`${row.videoId}-${i}`} className="truncate">
                    <span className="text-accent">[hit]</span> {row.title} — {row.hitTitle}
                  </li>
                ))}
                {fullMovieResult.sampleMissing.slice(0, 20).map((row, i) => (
                  <li key={`miss-${i}`} className="truncate">
                    <span className="text-muted">[miss]</span> {row.title}
                  </li>
                ))}
                {fullMovieResult.stats.errors.map((err, i) => (
                  <li key={`fm-err-${i}`} className="text-red-700">
                    ! {err}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          </div>
          </>
          ) : agentsReady ? (
            <div className="mt-10">
              <AgentDisabledNotice agentId={AGENT.FULL_MOVIE} agent={agentMeta(AGENT.FULL_MOVIE)} />
            </div>
          ) : null}

        {!agentsReady ? null : scraperOn ? (
        <details className="mt-10 border border-border/60 bg-surface/20 px-4 py-3">
          <summary className="cursor-pointer font-display text-base font-semibold text-muted">
            Advanced · {agentName(AGENT.YOUTUBE_SCRAPER)}
          </summary>
          <div className="mt-3">
            <AgentPanelHeader agentId={AGENT.YOUTUBE_SCRAPER} agent={agentMeta(AGENT.YOUTUBE_SCRAPER)} />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-muted">
              Year <span className="text-accent">*</span>
              <input
                type="number"
                min={1934}
                max={2100}
                placeholder="e.g. 2020"
                value={scraperYear}
                onChange={(e) => setScraperYear(e.target.value)}
                className="w-28 border border-border bg-surface px-2 py-1.5 text-text"
                required
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              Limit (optional)
              <input
                type="number"
                min={1}
                max={10000}
                placeholder="All"
                value={scraperLimit}
                onChange={(e) => setScraperLimit(e.target.value)}
                className="w-24 border border-border bg-surface px-2 py-1.5 text-text"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={scraperDryRun}
                onChange={(e) => setScraperDryRun(e.target.checked)}
                className="accent-accent"
              />
              Preview (no save)
            </label>
            <button
              type="button"
              onClick={() => scraperMutation.mutate()}
              disabled={
                scraperLive ||
                scraperMutation.isPending ||
                !scraperYear.trim()
              }
              className="bg-accent px-5 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft disabled:opacity-50"
            >
              {scraperLive || scraperMutation.isPending
                ? 'Running…'
                : scraperDryRun
                  ? 'Preview year scrape'
                  : 'Run year scrape'}
            </button>
            {scraperLive ? (
              <button
                type="button"
                onClick={() => scraperStopMutation.mutate()}
                disabled={scraperStopMutation.isPending}
                className="border border-border px-4 py-2.5 text-sm font-semibold text-text transition hover:bg-surface disabled:opacity-50"
              >
                Stop after current film
              </button>
            ) : null}
            {scraperStartError ? (
              <span className="text-sm text-red-700">{scraperStartError}</span>
            ) : null}
            {scraperMutation.isError && !scraperStartError ? (
              <span className="text-sm text-red-700">
                Scraper failed to start — check year, Python venv, Playwright
              </span>
            ) : null}
          </div>

          {scraperStatus && scraperStatus.status !== 'idle' ? (
            <div className="mt-6 space-y-4">
              <div className="border border-border/60 bg-surface/40 px-4 py-3 text-sm">
                <p className="text-xs uppercase tracking-wider text-muted">Live progress</p>
                <p className="mt-1 font-display text-lg text-text">
                  {scraperStatus.status === 'running' && scraperStatus.currentMovie
                    ? scraperStatus.currentMovie.titleEn
                    : scraperStatus.status === 'running'
                      ? 'Starting…'
                      : `Run ${scraperStatus.status}`}
                </p>
                <p className="mt-1 text-muted">
                  {scraperStatus.index > 0 && scraperStatus.total > 0
                    ? `${scraperStatus.index} of ${scraperStatus.total}`
                    : scraperStatus.total > 0
                      ? `0 of ${scraperStatus.total}`
                      : '—'}
                  {scraperStatus.phase ? ` · ${scraperStatus.phase}` : ''}
                  {scraperStatus.year != null ? ` · year ${scraperStatus.year}` : ''}
                  {scraperStatus.dryRun ? ' · preview' : ''}
                </p>
              </div>

              {scraperStatus.recentOutcomes?.length ? (
                <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-muted">
                  {[...scraperStatus.recentOutcomes].reverse().map((row, i) => (
                    <li key={`out-${row.movie}-${i}`} className="truncate">
                      <span className="text-accent">[{row.outcome}]</span> {row.movie}
                      {row.reason ? ` — ${row.reason}` : ''}
                    </li>
                  ))}
                </ul>
              ) : null}

              {(scraperStatus.status === 'completed' ||
                scraperStatus.status === 'stopped' ||
                scraperStatus.status === 'failed') && (
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                  {(
                    [
                      ['Processed', scraperStatus.counters.processed ?? 0],
                      ['Verified', scraperStatus.counters.verified ?? 0],
                      ['Written (PENDING)', scraperStatus.counters.written ?? 0],
                      ['Rejected', scraperStatus.counters.rejected ?? 0],
                      ['No hit', scraperStatus.counters.missing ?? 0],
                      ['Blocked', scraperStatus.counters.blocked ?? 0],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="border border-border/50 px-3 py-2">
                      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
                      <dd className="mt-0.5 tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {scraperStatus.error ? (
                <p className="text-sm text-red-700">{scraperStatus.error}</p>
              ) : null}
            </div>
          ) : null}
        </details>
        ) : agentsReady ? (
          <div className="mt-10">
            <AgentDisabledNotice
              agentId={AGENT.YOUTUBE_SCRAPER}
              agent={agentMeta(AGENT.YOUTUBE_SCRAPER)}
            />
          </div>
        ) : null}

        {monthlyOn ? (
        <>
        <div className="mt-10">
          <h3 className="font-display text-lg font-semibold">
            {agentName(AGENT.MONTHLY)} dashboard
          </h3>
          {latest && (
            <p className="mt-1 text-sm text-muted">
              Last: {MONTHS[latest.targetMonth - 1]} {latest.targetYear} · {latest.status}
            </p>
          )}
          <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
            {[
              ['Movies discovered', s?.moviesDiscovered ?? 0],
              ['New movies', s?.newMovies ?? 0],
              ['Updated movies', s?.updatedMovies ?? 0],
              ['Released today', s?.releasedToday ?? 0],
              ['Running today', s?.runningToday ?? 0],
              ['Upcoming', s?.upcoming ?? 0],
              ['Conflicts', s?.conflicts ?? 0],
              ['Needs review', s?.needsReview ?? 0],
              ['Active sources', s?.sourcesActive ?? 0],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
                <dd className="mt-1 font-display text-3xl tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-14">
          <h3 className="font-display text-lg font-semibold">Sources</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Type</th>
                  <th className="py-2 pr-4 font-medium">Priority</th>
                  <th className="py-2 pr-4 font-medium">Score</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {(sources.data ?? []).map((src) => (
                  <tr key={src.id} className="border-b border-border/40">
                    <td className="py-3 pr-4">{src.name}</td>
                    <td className="py-3 pr-4 text-muted">{src.type}</td>
                    <td className="py-3 pr-4 tabular-nums">{src.priority}</td>
                    <td className="py-3 pr-4 tabular-nums">{src.reliabilityScore.toFixed(2)}</td>
                    <td className="py-3">
                      {src.active ? 'Active' : 'Disabled'}
                      {src.official ? ' · Official' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-14">
          <h3 className="font-display text-lg font-semibold">Run History</h3>
          <ul className="mt-4 divide-y divide-border/50">
            {(runs.data ?? []).map((r) =>
              r ? (
                <li key={r.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                  <span>
                    {MONTHS[r.targetMonth - 1]} {r.targetYear} · {r.status}
                  </span>
                  <span className="text-muted">
                    +{r.moviesCreated} new · {r.moviesUpdated} updated · {r.conflictsDetected}{' '}
                    conflicts
                  </span>
                </li>
              ) : null,
            )}
          </ul>
        </div>

        {latest?.reportMarkdown && (
          <div className="mt-14">
            <h3 className="font-display text-lg font-semibold">Latest Report</h3>
            <pre className="mt-4 overflow-auto whitespace-pre-wrap border border-border/50 bg-canvas/50 p-4 text-xs leading-relaxed">
              {latest.reportMarkdown}
            </pre>
          </div>
        )}
        </>
        ) : null}
        </section>

        {/* ── Adjacent agents ─────────────────────────────────────── */}
        <section className="mt-10 pb-4">
          <p className="text-xs uppercase tracking-wider text-accent">Adjacent agents</p>
          <h2 className="mt-1 font-display text-xl font-semibold">Filmmaking & social</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Open their dedicated run pages when enabled.
          </p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {!agentsReady ? null : filmmakingOn ? (
            <li className="border border-border/60 px-4 py-4">
              <AgentPanelHeader agentId={AGENT.FILMMAKING} agent={agentMeta(AGENT.FILMMAKING)} />
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                <Link to="/admin/filmmaking/agent" className="text-accent hover:underline">
                  Run agent →
                </Link>
                <Link to="/admin/filmmaking/pending" className="text-muted hover:text-accent">
                  Pending review →
                </Link>
              </div>
            </li>
            ) : (
            <li>
              <AgentDisabledNotice agentId={AGENT.FILMMAKING} agent={agentMeta(AGENT.FILMMAKING)} />
            </li>
            )}
            {!agentsReady ? null : socialOn ? (
            <li className="border border-border/60 px-4 py-4">
              <h3 className="font-display text-base font-semibold">Social agents</h3>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                <li>
                  {agentName(AGENT.SOCIAL_HEALTH)}
                  {socialHealthOn ? '' : ' (disabled)'}
                </li>
                <li>
                  {agentName(AGENT.SOCIAL_DISCOVERY)}
                  {socialDiscoveryOn ? '' : ' (disabled)'}
                </li>
              </ul>
              <Link to="/admin/social" className="mt-3 inline-block text-sm text-accent hover:underline">
                Run social agents →
              </Link>
            </li>
            ) : (
            <li className="space-y-3">
              <AgentDisabledNotice
                agentId={AGENT.SOCIAL_HEALTH}
                agent={agentMeta(AGENT.SOCIAL_HEALTH)}
              />
              <AgentDisabledNotice
                agentId={AGENT.SOCIAL_DISCOVERY}
                agent={agentMeta(AGENT.SOCIAL_DISCOVERY)}
              />
            </li>
            )}
          </ul>
        </section>
      </div>
    </>
  );
}
