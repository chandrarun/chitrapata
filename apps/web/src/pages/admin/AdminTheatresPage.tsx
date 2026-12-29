import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import {
  THEATRE_TYPE_LABELS,
  TheatreList,
  type Theatre,
  type TheatreType,
} from '../../components/theatres/TheatreList.tsx';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../api/client.ts';
import { container } from '../../lib/layout.ts';
import { useSitePages } from '../../lib/sitePages.ts';

const fieldClass =
  'mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent';
const labelClass = 'block text-xs font-medium uppercase tracking-wider text-muted';

type FormState = {
  name: string;
  city: string;
  district: string;
  address: string;
  latitude: string;
  longitude: string;
  operator: string;
  website: string;
  status: Theatre['status'];
  theatreType: TheatreType;
  screenCount: string;
};

const EMPTY_FORM: FormState = {
  name: '',
  city: '',
  district: '',
  address: '',
  latitude: '',
  longitude: '',
  operator: '',
  website: '',
  status: 'ACTIVE',
  theatreType: 'UNKNOWN',
  screenCount: '',
};

function toForm(t: Theatre): FormState {
  return {
    name: t.name,
    city: t.city,
    district: t.district ?? '',
    address: t.address ?? '',
    latitude: t.latitude != null ? String(t.latitude) : '',
    longitude: t.longitude != null ? String(t.longitude) : '',
    operator: t.operator ?? '',
    website: t.website ?? '',
    status: t.status,
    theatreType: t.theatreType,
    screenCount: t.screenCount != null ? String(t.screenCount) : '',
  };
}

export default function AdminTheatresPage() {
  const qc = useQueryClient();
  const { pages } = useSitePages();
  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const theatresQuery = useQuery({
    queryKey: ['admin', 'theatres'],
    queryFn: () => apiGet<{ data: Theatre[] }>('/admin/theatres'),
    retry: 0,
  });
  const citiesQuery = useQuery({
    queryKey: ['admin', 'theatre-cities'],
    queryFn: () => apiGet<{ data: { id: string; nameEn: string }[] }>('/admin/theatres/cities'),
    staleTime: 300_000,
    retry: 0,
  });

  const theatres = useMemo(() => theatresQuery.data?.data ?? [], [theatresQuery.data]);
  const cityOptions = useMemo(() => {
    const names = new Set((citiesQuery.data?.data ?? []).map((c) => c.nameEn));
    for (const t of theatres) names.add(t.city);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [citiesQuery.data, theatres]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'theatres'] });
    void qc.invalidateQueries({ queryKey: ['theatres'] });
  };

  const save = useMutation({
    mutationFn: (f: FormState) => {
      const body = {
        ...f,
        latitude: f.latitude.trim() ? Number(f.latitude) : null,
        longitude: f.longitude.trim() ? Number(f.longitude) : null,
        screenCount: f.screenCount.trim() ? Number(f.screenCount) : null,
      };
      return editingId
        ? apiPatch<{ data: Theatre }>(`/admin/theatres/${editingId}`, body)
        : apiPost<{ data: Theatre }>('/admin/theatres', body);
    },
    onSuccess: (res) => {
      setMessage(`${res.data.name} was ${editingId ? 'updated' : 'added'}.`);
      setForm(null);
      setEditingId(null);
      refresh();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Could not save theatre'),
  });

  const remove = useMutation({
    mutationFn: (t: Theatre) => apiDelete(`/admin/theatres/${t.id}`),
    onSuccess: (_res, t) => {
      setMessage(`${t.name} was deleted.`);
      if (editingId === t.id) {
        setForm(null);
        setEditingId(null);
      }
      refresh();
    },
    onError: (err) => setMessage(err instanceof Error ? err.message : 'Could not delete theatre'),
  });

  const openForm = (t?: Theatre) => {
    setForm(t ? toForm(t) : EMPTY_FORM);
    setEditingId(t?.id ?? null);
    setError(null);
    setMessage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError(null);
    if (!form.name.trim() || !form.city.trim()) {
      setError('Enter the theatre name and city.');
      return;
    }
    if (form.theatreType === 'MULTIPLEX' && form.screenCount.trim() === '1') {
      setError('A multiplex has more than one screen.');
      return;
    }
    if (Boolean(form.latitude.trim()) !== Boolean(form.longitude.trim())) {
      setError('Enter both latitude and longitude, or leave both empty.');
      return;
    }
    const website = form.website.trim();
    save.mutate({ ...form, website: website && !/^https?:\/\//i.test(website) ? `https://${website}` : website });
  };

  return (
    <>
      <Seo title="Theatres | Admin" path="/admin/theatres" />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-wider text-muted">
          <Link to="/admin" className="hover:text-accent">
            Admin
          </Link>{' '}
          / Theatres
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">Theatres in Karnataka</h1>
            <p className="mt-2 text-muted">
              {pages.theatres ? 'Visible to visitors.' : 'Only admins can see this list.'}{' '}
              <Link to="/admin/settings" className="text-accent hover:underline">
                Configuration
              </Link>
            </p>
          </div>
          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] transition hover:bg-accent-soft"
          >
            <Plus size={16} aria-hidden="true" /> Add theatre
          </button>
        </div>

        {message ? (
          <p role="status" className="mt-4 text-sm text-accent">
            {message}
          </p>
        ) : null}

        {form ? (
          <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-xl border border-border/60 bg-surface/40 px-4 py-5">
            <h2 className="text-lg font-semibold">{editingId ? 'Edit theatre' : 'Add theatre'}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className={labelClass}>Theatre name</span>
                <input required maxLength={200} value={form.name} onChange={(e) => set('name', e.target.value)} className={fieldClass} />
              </label>
              <label>
                <span className={labelClass}>City / town</span>
                <input
                  required
                  maxLength={120}
                  list="theatre-city-options"
                  value={form.city}
                  onChange={(e) => set('city', e.target.value)}
                  className={fieldClass}
                />
                <datalist id="theatre-city-options">
                  {cityOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
              <label>
                <span className={labelClass}>District</span>
                <input maxLength={120} value={form.district} onChange={(e) => set('district', e.target.value)} className={fieldClass} />
              </label>
              <label className="sm:col-span-2">
                <span className={labelClass}>Address</span>
                <input maxLength={500} value={form.address} onChange={(e) => set('address', e.target.value)} className={fieldClass} />
              </label>
              <label>
                <span className={labelClass}>Latitude (optional)</span>
                <input
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={form.latitude}
                  onChange={(e) => set('latitude', e.target.value)}
                  className={fieldClass}
                  placeholder="12.9716"
                />
              </label>
              <label>
                <span className={labelClass}>Longitude (optional)</span>
                <input
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={form.longitude}
                  onChange={(e) => set('longitude', e.target.value)}
                  className={fieldClass}
                  placeholder="77.5946"
                />
              </label>
              <label>
                <span className={labelClass}>Operator (optional)</span>
                <input maxLength={200} value={form.operator} onChange={(e) => set('operator', e.target.value)} className={fieldClass} />
              </label>
              <label>
                <span className={labelClass}>Website (optional)</span>
                <input
                  inputMode="url"
                  maxLength={490}
                  value={form.website}
                  onChange={(e) => set('website', e.target.value)}
                  className={fieldClass}
                  placeholder="https://"
                />
              </label>
              <label>
                <span className={labelClass}>Theatre type</span>
                <select
                  value={form.theatreType}
                  onChange={(e) => {
                    const theatreType = e.target.value as TheatreType;
                    setForm((f) =>
                      f
                        ? {
                            ...f,
                            theatreType,
                            screenCount:
                              theatreType === 'SINGLE_SCREEN'
                                ? '1'
                                : theatreType === 'UNKNOWN' || f.screenCount === '1'
                                  ? ''
                                  : f.screenCount,
                          }
                        : f,
                    );
                  }}
                  className={fieldClass}
                >
                  {(Object.keys(THEATRE_TYPE_LABELS) as TheatreType[]).map((k) => (
                    <option key={k} value={k}>
                      {THEATRE_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className={labelClass}>Number of screens (optional)</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  step={1}
                  disabled={form.theatreType === 'SINGLE_SCREEN'}
                  value={form.screenCount}
                  onChange={(e) => set('screenCount', e.target.value)}
                  className={`${fieldClass} disabled:opacity-60`}
                />
              </label>
              <label>
                <span className={labelClass}>Status</span>
                <select
                  value={form.status}
                  onChange={(e) => set('status', e.target.value as Theatre['status'])}
                  className={fieldClass}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="UNKNOWN">Unknown</option>
                </select>
              </label>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            ) : null}
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={save.isPending}
                className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] disabled:opacity-60"
              >
                {save.isPending ? 'Saving…' : editingId ? 'Save changes' : 'Add theatre'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm(null);
                  setEditingId(null);
                }}
                className="rounded-xl border border-border px-4 py-2.5 text-sm text-muted hover:text-text"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        <div className="mt-8">
          {theatresQuery.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : theatresQuery.isError ? (
            <EmptyState
              title="Could not load theatres"
              actionLabel="Try again"
              onAction={() => void theatresQuery.refetch()}
            />
          ) : (
            <TheatreList
              theatres={theatres}
              actions={(t) => (
                <>
                  <button
                    type="button"
                    onClick={() => openForm(t)}
                    aria-label={`Edit ${t.name}`}
                    className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-accent"
                  >
                    <Pencil size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete ${t.name}?`)) remove.mutate(t);
                    }}
                    aria-label={`Delete ${t.name}`}
                    className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-red-400"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </>
              )}
            />
          )}
        </div>
      </div>
    </>
  );
}
