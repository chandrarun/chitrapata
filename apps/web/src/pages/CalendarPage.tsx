import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useCalendar } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';

const RELEASED = new Set(['RELEASED', 'THEATRICAL', 'OTT', 'COMPLETED']);

const MONTH_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEPT',
  'OCT',
  'NOV',
  'DEC',
];

type CalEvent = {
  id: string;
  titleEn: string;
  titleKn?: string | null;
  date: string;
  eventType: string;
  description?: string | null;
  movie?: {
    slug: string;
    titleEn: string;
    titleKn?: string | null;
    posterUrl?: string | null;
    status?: string;
    year?: number | null;
  } | null;
};

function dayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${MONTH_SHORT[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, '0')}`;
}

function statusLabel(event: CalEvent): string {
  const status = event.movie?.status?.toUpperCase();
  if (status && RELEASED.has(status)) return 'Released';
  if (event.eventType === 'RELEASE') {
    if (status === 'ANNOUNCED') return 'Announced';
    const t = Date.parse(event.date);
    if (!Number.isNaN(t) && t > Date.now()) return 'Upcoming';
    if (status) return 'Upcoming';
  }
  return event.eventType.replaceAll('_', ' ');
}

export default function CalendarPage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const { data, isLoading, isError, refetch } = useCalendar(month);
  const events = (data?.data ?? []) as CalEvent[];

  const label = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString(language === 'kn' ? 'kn-IN' : 'en-IN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }, [month, language]);

  const grouped = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const e of events) {
      const key = e.date.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(e);
      map.set(key, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [events]);

  function shift(delta: number) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  }

  return (
    <>
      <Seo title={`${t('nav.calendar')} | ಚಿತ್ರಪಟ`} path="/calendar" />
      <div className={`${container} py-10`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-kannada text-3xl font-semibold">{t('nav.calendar')}</h1>
            <p className="mt-2 text-sm text-muted">Kannada films releasing this month — released and upcoming</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shift(-1)}
              className="rounded-full border border-border px-3 py-1 text-sm"
            >
              ←
            </button>
            <span className="min-w-40 text-center text-sm text-muted">{label}</span>
            <button
              type="button"
              onClick={() => shift(1)}
              className="rounded-full border border-border px-3 py-1 text-sm"
            >
              →
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="mt-10 space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
        ) : events.length === 0 ? (
          <EmptyState title="No releases this month" description="Try another month, or check Upcoming on Movies." />
        ) : (
          <div className="mt-10 space-y-8">
            {grouped.map(([day, dayEvents]) => (
              <section key={day}>
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-accent">
                  {dayLabel(dayEvents[0]!.date)}
                </h2>
                <ul className="mt-3 divide-y divide-border border-t border-border">
                  {dayEvents.map((e) => {
                    const title = language === 'kn' ? e.titleKn || e.titleEn : e.titleEn;
                    const movieTitle = e.movie
                      ? language === 'kn'
                        ? e.movie.titleKn || e.movie.titleEn
                        : e.movie.titleEn
                      : null;
                    const href = e.movie?.slug ? `/movies/${e.movie.slug}` : null;
                    const row = (
                      <div className="flex items-center gap-4 py-4">
                        {e.movie?.posterUrl ? (
                          <img
                            src={e.movie.posterUrl}
                            alt=""
                            className="h-16 w-11 shrink-0 rounded-md object-cover ring-1 ring-border/50"
                          />
                        ) : (
                          <div className="flex h-16 w-11 shrink-0 items-center justify-center rounded-md bg-surface-2 text-[9px] uppercase tracking-wider text-muted ring-1 ring-border/50">
                            —
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-xs uppercase tracking-widest text-accent">{statusLabel(e)}</p>
                          <p className="truncate font-kannada text-lg font-medium">{title}</p>
                          {movieTitle && movieTitle !== title ? (
                            <p className="truncate text-sm text-muted">{movieTitle}</p>
                          ) : null}
                          {e.description ? <p className="mt-0.5 text-xs text-muted">{e.description}</p> : null}
                        </div>
                        <time className="shrink-0 text-sm tabular-nums text-muted">{day.slice(8, 10)}</time>
                      </div>
                    );
                    return (
                      <li key={e.id}>
                        {href ? (
                          <Link to={href} className="block transition hover:bg-surface/40">
                            {row}
                          </Link>
                        ) : (
                          row
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
