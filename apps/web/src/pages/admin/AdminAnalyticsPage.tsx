import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { RefreshCw, X } from 'lucide-react';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { apiGet, ApiClientError } from '../../api/client.ts';
import { container } from '../../lib/layout.ts';

// ── Types ───────────────────────────────────────────────────────────────────

type Totals = {
  pageViews: number;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  sessions: number;
  totalTimeMs: number;
  avgSessionMs: number;
  avgTimePerPageMs: number;
  pagesPerSession: number;
  bounceRate: number;
};

type Entity = { slug: string; title: string; views: number; visitors: number; totalTimeMs: number };
type Labelled = { label: string; visitors: number };

type Overview = {
  range: { days: number; since: string; until: string; timezone: string };
  totals: Totals;
  previous: Totals;
  live: { visitors: number; pages: { path: string; visitors: number }[] };
  daily: { day: string; visitors: number; views: number; sessions: number; totalTimeMs: number }[];
  sections: { section: string; views: number; visitors: number; totalTimeMs: number; avgTimeMs: number }[];
  topPages: { path: string; section: string; views: number; visitors: number; avgTimeMs: number }[];
  landingPages: { path: string; sessions: number }[];
  referrers: { source: string; sessions: number }[];
  devices: Labelled[];
  browsers: Labelled[];
  operatingSystems: Labelled[];
  languages: Labelled[];
  hourly: { hour: number; views: number; visitors: number }[];
  topMovies: Entity[];
  topPeople: Entity[];
  topNews: Entity[];
};

type ActivityRow = {
  id: string;
  visitorId: string;
  sessionId: string;
  path: string;
  section: string;
  title: string | null;
  referrerHost: string | null;
  device: string;
  browser: string | null;
  os: string | null;
  language: string | null;
  isNewVisitor: boolean;
  durationMs: number;
  createdAt: string;
  lastSeenAt: string;
};

type VisitorDetail = {
  visitorId: string;
  firstSeen: string;
  lastSeen: string;
  device: string;
  browser: string | null;
  os: string | null;
  pageViews: number;
  totalTimeMs: number;
  sessions: {
    sessionId: string;
    startedAt: string;
    referrerHost: string | null;
    totalTimeMs: number;
    pages: { path: string; section: string; durationMs: number; at: string }[];
  }[];
};

// ── Formatting ──────────────────────────────────────────────────────────────

const RANGES = [
  { days: 1, label: 'Last 24 hours' },
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
  { days: 365, label: 'Last 12 months' },
] as const;

const SECTION_LABELS: Record<string, string> = {
  home: 'Home',
  movies: 'Movies',
  news: 'News',
  people: 'People',
  gallery: 'Gallery',
  scripts: 'Scripts',
  calendar: 'Calendar',
  search: 'Search',
  filmmaking: 'Filmmaking',
  info: 'Info pages',
  other: 'Other',
};

const sectionLabel = (s: string) => SECTION_LABELS[s] ?? s;
const num = (n: number) => Math.round(n).toLocaleString();
const pct = (n: number) => `${(n * 100).toFixed(n < 0.1 && n > 0 ? 1 : 0)}%`;

function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function delta(cur: number, prev: number): { text: string; good: boolean | null } {
  if (!prev) return { text: cur ? 'new' : '—', good: cur ? true : null };
  const d = (cur - prev) / prev;
  return { text: `${d >= 0 ? '+' : ''}${(d * 100).toFixed(0)}%`, good: d === 0 ? null : d > 0 };
}

const card = 'rounded-2xl border border-border/70 bg-surface p-5';
const th = 'px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-muted';
const td = 'px-3 py-2';

// ── Small building blocks ───────────────────────────────────────────────────

function Panel({ title, hint, children, className = '' }: { title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`${card} ${className}`}>
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Kpi({
  label,
  value,
  cur,
  prev,
  invert = false,
  sub,
}: {
  label: string;
  value: string;
  cur: number;
  prev: number;
  invert?: boolean;
  sub?: string;
}) {
  const d = delta(cur, prev);
  const good = d.good == null ? null : invert ? !d.good : d.good;
  return (
    <div className={card}>
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-text">{value}</p>
      <p className="mt-1 text-xs">
        <span className={good == null ? 'text-muted' : good ? 'text-emerald-400' : 'text-red-400'}>{d.text}</span>
        <span className="text-muted"> vs previous period</span>
      </p>
      {sub ? <p className="mt-1 text-xs text-muted">{sub}</p> : null}
    </div>
  );
}

function Bars({
  rows,
  format = num,
  capitalize = false,
}: {
  rows: { label: string; value: number; sub?: string }[];
  format?: (n: number) => string;
  capitalize?: boolean;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((n, r) => n + r.value, 0) || 1;
  if (!rows.length) return <p className="text-sm text-muted">No data yet.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className={`truncate text-text ${capitalize ? 'capitalize' : ''}`} title={r.label}>
              {r.label}
            </span>
            <span className="shrink-0 text-xs text-muted">
              {format(r.value)} · {pct(r.value / total)}
              {r.sub ? ` · ${r.sub}` : ''}
            </span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-border/50">
            <div className="h-1.5 rounded-full bg-accent" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

type Metric = 'visitors' | 'views' | 'sessions' | 'totalTimeMs';
const METRICS: { key: Metric; label: string }[] = [
  { key: 'visitors', label: 'Visitors' },
  { key: 'views', label: 'Page views' },
  { key: 'sessions', label: 'Visits' },
  { key: 'totalTimeMs', label: 'Time spent' },
];

function TrendChart({ data }: { data: Overview['daily'] }) {
  const [metric, setMetric] = useState<Metric>('visitors');
  const [hover, setHover] = useState<number | null>(null);
  const values = data.map((d) => d[metric]);
  const max = Math.max(1, ...values);
  const W = 720;
  const H = 200;
  const pad = 8;
  const step = data.length > 1 ? (W - pad * 2) / (data.length - 1) : 0;
  const pts = values.map((v, i) => [pad + i * step, H - pad - (v / max) * (H - pad * 2)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = pts.length ? `${line} L${pts[pts.length - 1]![0]},${H - pad} L${pts[0]![0]},${H - pad} Z` : '';
  const fmt = metric === 'totalTimeMs' ? duration : num;
  const shown = hover != null ? data[hover] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setMetric(m.key)}
              className={`rounded-full px-3 py-1 text-xs transition ${
                metric === m.key ? 'bg-accent text-[#14241c]' : 'border border-border text-muted hover:text-text'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">
          {shown ? (
            <>
              {new Date(`${shown.day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}:{' '}
              <span className="text-text">{fmt(shown[metric])}</span>
            </>
          ) : (
            <>
              Peak: <span className="text-text">{fmt(max === 1 && !values.some(Boolean) ? 0 : max)}</span>
            </>
          )}
        </p>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 h-52 w-full"
        preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * W;
          setHover(step ? Math.max(0, Math.min(data.length - 1, Math.round((x - pad) / step))) : 0);
        }}
      >
        <path d={area} className="fill-accent/15" />
        <path d={line} className="fill-none stroke-accent" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        {hover != null && pts[hover] ? (
          <line
            x1={pts[hover]![0]}
            x2={pts[hover]![0]}
            y1={pad}
            y2={H - pad}
            className="stroke-border"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{data[0]?.day}</span>
        <span>{data[data.length - 1]?.day}</span>
      </div>
    </div>
  );
}

function HourlyChart({ data }: { data: Overview['hourly'] }) {
  const max = Math.max(1, ...data.map((h) => h.views));
  return (
    <div>
      <div className="flex h-32 items-end gap-1">
        {data.map((h) => (
          <div
            key={h.hour}
            className="flex-1 rounded-t bg-accent/70 transition hover:bg-accent"
            style={{ height: `${Math.max(2, (h.views / max) * 100)}%` }}
            title={`${String(h.hour).padStart(2, '0')}:00 — ${num(h.views)} views, ${num(h.visitors)} visitors`}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
        <span>23:00</span>
      </div>
    </div>
  );
}

function EntityList({ rows, base }: { rows: Entity[]; base: string }) {
  if (!rows.length) return <p className="text-sm text-muted">No views yet.</p>;
  return (
    <ol className="space-y-2 text-sm">
      {rows.map((r, i) => (
        <li key={r.slug} className="flex items-baseline gap-2">
          <span className="w-5 shrink-0 text-xs text-muted">{i + 1}.</span>
          <Link to={`${base}/${r.slug}`} className="min-w-0 flex-1 truncate hover:text-accent" title={r.title}>
            {r.title}
          </Link>
          <span className="shrink-0 text-xs text-muted">
            {num(r.views)} views · {duration(r.totalTimeMs)}
          </span>
        </li>
      ))}
    </ol>
  );
}

// ── Visitor drawer ──────────────────────────────────────────────────────────

function VisitorDrawer({ visitorId, onClose }: { visitorId: string; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['admin-analytics-visitor', visitorId],
    queryFn: () => apiGet<{ data: VisitorDetail }>(`/admin/analytics/visitors/${visitorId}`).then((r) => r.data),
  });
  const v = q.data;
  return (
    <div className="fixed inset-0 z-80 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="h-full w-full max-w-lg overflow-y-auto border-l border-border bg-bg p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Visitor</p>
            <h2 className="mt-1 font-mono text-sm">{visitorId}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-muted hover:text-text">
            <X className="h-4 w-4" />
          </button>
        </div>
        {q.isLoading ? <Skeleton className="mt-6 h-40" /> : null}
        {v ? (
          <>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">First seen</dt>
                <dd>{when(v.firstSeen)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Last seen</dt>
                <dd>{when(v.lastSeen)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Visits · pages</dt>
                <dd>
                  {v.sessions.length} · {v.pageViews}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Total time</dt>
                <dd>{duration(v.totalTimeMs)}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted">Device</dt>
                <dd className="capitalize">
                  {v.device} · {v.browser ?? '—'} · {v.os ?? '—'}
                </dd>
              </div>
            </dl>
            <h3 className="mt-6 text-sm font-semibold">Visits</h3>
            <ol className="mt-3 space-y-4">
              {v.sessions.map((s) => (
                <li key={s.sessionId} className="rounded-xl border border-border/70 p-3">
                  <p className="text-xs text-muted">
                    {when(s.startedAt)} · {duration(s.totalTimeMs)} · from {s.referrerHost ?? 'direct'}
                  </p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {s.pages.map((p, i) => (
                      <li key={`${p.at}-${i}`} className="flex justify-between gap-3">
                        <Link to={p.path} className="truncate hover:text-accent" title={p.path}>
                          {p.path}
                        </Link>
                        <span className="shrink-0 text-xs text-muted">{duration(p.durationMs)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </aside>
    </div>
  );
}

// ── Activity log ────────────────────────────────────────────────────────────

function ActivityLog({ onVisitor }: { onVisitor: (id: string) => void }) {
  const [section, setSection] = useState('');
  const q = useInfiniteQuery({
    queryKey: ['admin-analytics-activity', section],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ limit: '50' });
      if (pageParam) params.set('before', pageParam);
      if (section) params.set('section', section);
      return apiGet<{ data: ActivityRow[]; nextBefore: string | null }>(`/admin/analytics/activity?${params}`);
    },
    getNextPageParam: (last) => last.nextBefore,
    refetchInterval: 60_000,
  });
  const rows = q.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <Panel title="Activity log" hint="Every page view, newest first. Click a visitor to see their full journey.">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select
          value={section}
          onChange={(e) => setSection(e.target.value)}
          className="rounded-lg border border-border bg-bg px-3 py-1.5 text-xs text-text outline-none focus:border-accent"
        >
          <option value="">All sections</option>
          {Object.entries(SECTION_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr>
              <th className={th}>Time</th>
              <th className={th}>Visitor</th>
              <th className={th}>Page</th>
              <th className={th}>Section</th>
              <th className={th}>Time on page</th>
              <th className={th}>Device</th>
              <th className={th}>Came from</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border/60">
                <td className={`${td} whitespace-nowrap text-xs text-muted`}>{when(r.createdAt)}</td>
                <td className={td}>
                  <button
                    type="button"
                    onClick={() => onVisitor(r.visitorId)}
                    className="font-mono text-xs text-accent hover:underline"
                  >
                    {r.visitorId.slice(0, 8)}
                  </button>
                  {r.isNewVisitor ? (
                    <span className="ml-1.5 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">new</span>
                  ) : null}
                </td>
                <td className={`${td} max-w-[18rem]`}>
                  <Link to={r.path} className="block truncate hover:text-accent" title={r.path}>
                    {r.title ?? r.path}
                  </Link>
                  {r.title ? <span className="block truncate text-[11px] text-muted">{r.path}</span> : null}
                </td>
                <td className={`${td} text-xs`}>{sectionLabel(r.section)}</td>
                <td className={`${td} text-xs`}>{r.durationMs ? duration(r.durationMs) : '—'}</td>
                <td className={`${td} text-xs capitalize text-muted`}>
                  {r.device} · {r.browser ?? '—'}
                </td>
                <td className={`${td} text-xs text-muted`}>{r.referrerHost ?? '—'}</td>
              </tr>
            ))}
            {!rows.length && !q.isLoading ? (
              <tr>
                <td colSpan={7} className={`${td} py-6 text-center text-sm text-muted`}>
                  No activity recorded yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {q.hasNextPage ? (
        <button
          type="button"
          onClick={() => void q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
          className="mt-4 rounded-xl border border-border px-4 py-2 text-xs text-muted transition hover:border-accent hover:text-text disabled:opacity-50"
        >
          {q.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      ) : null}
    </Panel>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [visitor, setVisitor] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ['admin-analytics', days],
    queryFn: () => apiGet<{ data: Overview }>(`/admin/analytics/overview?days=${days}`).then((r) => r.data),
    refetchInterval: 60_000,
  });
  const o = q.data;

  const sectionRows = useMemo(() => {
    if (!o) return [];
    const totalTime = o.sections.reduce((n, s) => n + s.totalTimeMs, 0) || 1;
    return o.sections.map((s) => ({ ...s, share: s.totalTimeMs / totalTime }));
  }, [o]);

  return (
    <>
      <Seo title="Analytics" path="/admin/analytics" noIndex />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin" className="hover:text-accent">
            Admin
          </Link>{' '}
          · Analytics
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold">Site analytics</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Anonymous, first-party visitor statistics. Admin browsing, bots, and visitors with Do Not Track are
              excluded. Times are in India Standard Time.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {o ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                {o.live.visitors} online now
              </span>
            ) : null}
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text outline-none focus:border-accent"
            >
              {RANGES.map((r) => (
                <option key={r.days} value={r.days}>
                  {r.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void q.refetch()}
              aria-label="Refresh"
              className="rounded-lg border border-border p-2 text-muted transition hover:border-accent hover:text-text"
            >
              <RefreshCw className={`h-4 w-4 ${q.isFetching ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {q.isError ? (
          <p className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            {q.error instanceof ApiClientError ? q.error.message : 'Could not load analytics.'}
          </p>
        ) : null}

        {q.isLoading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        ) : null}

        {o ? (
          <div className="mt-8 space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi
                label="Unique visitors"
                value={num(o.totals.visitors)}
                cur={o.totals.visitors}
                prev={o.previous.visitors}
                sub={`${num(o.totals.newVisitors)} new · ${num(o.totals.returningVisitors)} returning`}
              />
              <Kpi label="Visits" value={num(o.totals.sessions)} cur={o.totals.sessions} prev={o.previous.sessions} />
              <Kpi
                label="Page views"
                value={num(o.totals.pageViews)}
                cur={o.totals.pageViews}
                prev={o.previous.pageViews}
                sub={`${o.totals.pagesPerSession.toFixed(1)} pages per visit`}
              />
              <Kpi
                label="Total time on site"
                value={duration(o.totals.totalTimeMs)}
                cur={o.totals.totalTimeMs}
                prev={o.previous.totalTimeMs}
              />
              <Kpi
                label="Avg. visit duration"
                value={duration(o.totals.avgSessionMs)}
                cur={o.totals.avgSessionMs}
                prev={o.previous.avgSessionMs}
              />
              <Kpi
                label="Avg. time per page"
                value={duration(o.totals.avgTimePerPageMs)}
                cur={o.totals.avgTimePerPageMs}
                prev={o.previous.avgTimePerPageMs}
              />
              <Kpi
                label="Bounce rate"
                value={pct(o.totals.bounceRate)}
                cur={o.totals.bounceRate}
                prev={o.previous.bounceRate}
                invert
                sub="Visits that viewed only one page"
              />
              <Kpi
                label="New visitors"
                value={num(o.totals.newVisitors)}
                cur={o.totals.newVisitors}
                prev={o.previous.newVisitors}
                sub={o.totals.visitors ? `${pct(o.totals.newVisitors / o.totals.visitors)} of visitors` : undefined}
              />
            </div>

            <Panel title="Traffic over time" hint="Daily totals for the selected period.">
              <TrendChart data={o.daily} />
            </Panel>

            <Panel
              title="Where visitors spend their time"
              hint="Sections ranked by total time spent (foreground time only)."
            >
              {sectionRows.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr>
                        <th className={th}>Section</th>
                        <th className={`${th} w-1/3`}>Share of time</th>
                        <th className={th}>Total time</th>
                        <th className={th}>Avg. per view</th>
                        <th className={th}>Views</th>
                        <th className={th}>Visitors</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectionRows.map((s) => (
                        <tr key={s.section} className="border-t border-border/60">
                          <td className={`${td} font-medium`}>{sectionLabel(s.section)}</td>
                          <td className={td}>
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 rounded-full bg-border/50">
                                <div className="h-2 rounded-full bg-accent" style={{ width: `${s.share * 100}%` }} />
                              </div>
                              <span className="w-10 text-right text-xs text-muted">{pct(s.share)}</span>
                            </div>
                          </td>
                          <td className={td}>{duration(s.totalTimeMs)}</td>
                          <td className={td}>{duration(s.avgTimeMs)}</td>
                          <td className={td}>{num(s.views)}</td>
                          <td className={td}>{num(s.visitors)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted">No data yet.</p>
              )}
            </Panel>

            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title="Most viewed films">
                <EntityList rows={o.topMovies} base="/movies" />
              </Panel>
              <Panel title="Most viewed people">
                <EntityList rows={o.topPeople} base="/people" />
              </Panel>
              <Panel title="Most read news">
                <EntityList rows={o.topNews} base="/news" />
              </Panel>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Top pages">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className={th}>Page</th>
                        <th className={th}>Views</th>
                        <th className={th}>Visitors</th>
                        <th className={th}>Avg. time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.topPages.map((p) => (
                        <tr key={p.path} className="border-t border-border/60">
                          <td className={`${td} max-w-[16rem]`}>
                            <Link to={p.path} className="block truncate hover:text-accent" title={p.path}>
                              {p.path}
                            </Link>
                          </td>
                          <td className={td}>{num(p.views)}</td>
                          <td className={td}>{num(p.visitors)}</td>
                          <td className={td}>{duration(p.avgTimeMs)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!o.topPages.length ? <p className="text-sm text-muted">No data yet.</p> : null}
                </div>
              </Panel>
              <div className="grid gap-6">
                <Panel title="Landing pages" hint="First page of each visit.">
                  <Bars rows={o.landingPages.map((p) => ({ label: p.path, value: p.sessions }))} />
                </Panel>
                <Panel title="Traffic sources" hint="Where visits came from.">
                  <Bars rows={o.referrers.map((r) => ({ label: r.source, value: r.sessions }))} />
                </Panel>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              <Panel title="Devices">
                <Bars capitalize rows={o.devices.map((d) => ({ label: d.label, value: d.visitors }))} />
              </Panel>
              <Panel title="Browsers">
                <Bars rows={o.browsers.map((d) => ({ label: d.label, value: d.visitors }))} />
              </Panel>
              <Panel title="Operating systems">
                <Bars rows={o.operatingSystems.map((d) => ({ label: d.label, value: d.visitors }))} />
              </Panel>
              <Panel title="Site language">
                <Bars
                  rows={o.languages.map((d) => ({
                    label: d.label === 'kn' ? 'Kannada' : d.label === 'en' ? 'English' : d.label,
                    value: d.visitors,
                  }))}
                />
              </Panel>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title="Busiest hours" hint="Page views by hour of day (IST)." className="lg:col-span-2">
                <HourlyChart data={o.hourly} />
              </Panel>
              <Panel title="Online now" hint="Visitors active in the last 5 minutes.">
                {o.live.pages.length ? (
                  <Bars rows={o.live.pages.map((p) => ({ label: p.path, value: p.visitors }))} />
                ) : (
                  <p className="text-sm text-muted">Nobody right now.</p>
                )}
              </Panel>
            </div>

            <ActivityLog onVisitor={setVisitor} />
          </div>
        ) : null}
      </div>
      {visitor ? <VisitorDrawer visitorId={visitor} onClose={() => setVisitor(null)} /> : null}
    </>
  );
}
