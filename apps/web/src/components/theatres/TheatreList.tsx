import { useMemo, useState, type ReactNode } from 'react';
import { Globe, MapPin } from 'lucide-react';
import { EmptyState } from '../common/EmptyState.tsx';

export type Theatre = {
  id: string;
  name: string;
  slug: string;
  city: string;
  district: string | null;
  state: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  operator: string | null;
  website: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'UNKNOWN';
  theatreType: TheatreType;
  screenCount: number | null;
};

export type TheatreType = 'MULTIPLEX' | 'SINGLE_SCREEN' | 'UNKNOWN';

export const THEATRE_TYPE_LABELS: Record<TheatreType, string> = {
  MULTIPLEX: 'Multiplex',
  SINGLE_SCREEN: 'Single screen',
  UNKNOWN: 'Unknown',
};

function typeLabel(t: Theatre): string | null {
  if (t.theatreType === 'UNKNOWN') return null;
  const label = THEATRE_TYPE_LABELS[t.theatreType];
  return t.theatreType === 'MULTIPLEX' && t.screenCount ? `${label} · ${t.screenCount} screens` : label;
}

export function theatreMapUrl(t: Theatre): string {
  const query =
    t.latitude != null && t.longitude != null
      ? `${t.latitude},${t.longitude}`
      : [t.name, t.address, t.city, t.district, t.state].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

const filterClass =
  'rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-text outline-none focus:border-accent';

export function TheatreList({
  theatres,
  actions,
}: {
  theatres: Theatre[];
  actions?: (theatre: Theatre) => ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [type, setType] = useState<TheatreType | ''>('');

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of theatres) counts.set(t.city, (counts.get(t.city) ?? 0) + 1);
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [theatres]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byCity = new Map<string, Theatre[]>();
    for (const t of theatres) {
      if (city && t.city !== city) continue;
      if (type && t.theatreType !== type) continue;
      if (q && ![t.name, t.city, t.district, t.address, t.operator].some((v) => v?.toLowerCase().includes(q))) {
        continue;
      }
      const list = byCity.get(t.city) ?? [];
      list.push(t);
      byCity.set(t.city, list);
    }
    return [...byCity.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [theatres, query, city, type]);

  const shown = groups.reduce((sum, [, list]) => sum + list.length, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search theatres or locations"
          aria-label="Search theatres"
          className={`${filterClass} w-full min-w-0 sm:max-w-sm sm:flex-1`}
        />
        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City" className={filterClass}>
          <option value="">All cities</option>
          {cities.map(([name, count]) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as TheatreType | '')}
          aria-label="Theatre type"
          className={filterClass}
        >
          <option value="">All types</option>
          {(Object.keys(THEATRE_TYPE_LABELS) as TheatreType[]).map((k) => (
            <option key={k} value={k}>
              {k === 'UNKNOWN' ? 'Type unknown' : THEATRE_TYPE_LABELS[k]} (
              {theatres.filter((t) => t.theatreType === k).length})
            </option>
          ))}
        </select>
        <span className="text-sm text-muted tabular-nums">
          {shown} {shown === 1 ? 'theatre' : 'theatres'}
        </span>
      </div>

      {groups.length === 0 ? (
        <EmptyState className="mt-8" title="No theatres found" description="Try another search, city or type." />
      ) : (
        <div className="mt-8 space-y-10">
          {groups.map(([name, list]) => (
            <section key={name}>
              <h2 className="text-lg font-semibold">
                {name} <span className="text-sm font-normal text-muted">({list.length})</span>
              </h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((t) => (
                  <li key={t.id} className="flex flex-col rounded-xl border border-border bg-surface p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{t.name}</p>
                      {t.status !== 'ACTIVE' ? (
                        <span className="shrink-0 rounded bg-surface-2 px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted">
                          {t.status}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {[t.address, t.district && t.district !== t.city ? `${t.district} district` : null]
                        .filter(Boolean)
                        .join(' · ') || `${t.city}, ${t.state}`}
                    </p>
                    {typeLabel(t) ? (
                      <p className="mt-2">
                        <span className="rounded bg-accent/10 px-2 py-0.5 text-xs text-accent">{typeLabel(t)}</span>
                      </p>
                    ) : null}
                    {t.operator ? <p className="mt-1 text-xs text-muted">Operated by {t.operator}</p> : null}
                    <div className="mt-auto flex flex-wrap items-center gap-4 pt-3 text-sm">
                      <a
                        href={theatreMapUrl(t)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-accent hover:underline"
                      >
                        <MapPin size={14} aria-hidden="true" /> View on map
                      </a>
                      {t.website && /^https?:\/\//i.test(t.website) ? (
                        <a
                          href={t.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-muted hover:text-accent"
                        >
                          <Globe size={14} aria-hidden="true" /> Website
                        </a>
                      ) : null}
                      {actions ? <div className="ml-auto flex items-center gap-1">{actions(t)}</div> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <p className="mt-10 text-xs text-muted">
        Theatre data includes information from{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
          © OpenStreetMap contributors
        </a>{' '}
        and{' '}
        <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noreferrer" className="underline">
          Overture Maps Foundation
        </a>
        .
      </p>
    </div>
  );
}
