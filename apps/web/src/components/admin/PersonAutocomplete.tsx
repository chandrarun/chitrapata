import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UserPlus, UserCheck } from 'lucide-react';
import { apiGet } from '../../api/client.ts';

export type PersonSuggestion = {
  id: string;
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  portraitUrl?: string | null;
  roles?: { profession: string }[];
};

type Props = {
  value: string;
  personId?: string;
  /** Free typing — the row is no longer linked to a specific person. */
  onType: (name: string) => void;
  onSelect: (person: PersonSuggestion) => void;
  className?: string;
  placeholder?: string;
};

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function rolesLine(p: PersonSuggestion): string {
  return (p.roles ?? [])
    .map((r) => r.profession.replaceAll('_', ' ').toLowerCase())
    .slice(0, 3)
    .join(' · ');
}

export function PersonAutocomplete({ value, personId, onType, onSelect, className, placeholder }: Props) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  const term = useDebounced(value.trim(), 200);
  const enabled = term.length >= 2 && !personId;

  const q = useQuery({
    queryKey: ['admin-person-suggest', term],
    queryFn: () =>
      apiGet<{ data: PersonSuggestion[] }>(
        `/admin/people?q=${encodeURIComponent(term)}&pageSize=8`,
      ).then((r) => r.data),
    enabled,
    staleTime: 30_000,
  });

  const suggestions = enabled ? (q.data ?? []) : [];
  const searching = enabled && (q.isFetching || term !== value.trim());
  const exactMatch = suggestions.some((p) => p.nameEn.toLowerCase() === value.trim().toLowerCase());
  const isNew = !personId && value.trim().length >= 2 && !searching && !exactMatch;

  useEffect(() => {
    setActive(0);
  }, [term]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  function choose(p: PersonSuggestion) {
    onSelect(p);
    setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const p = suggestions[active];
      if (p) choose(p);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && enabled && suggestions.length > 0;

  return (
    <div ref={wrapRef} className="relative">
      <input
        value={value}
        onChange={(e) => {
          onType(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={className}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
      />
      {showList ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-border bg-surface py-1 shadow-lg"
        >
          {suggestions.map((p, i) => (
            <li
              key={p.id}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(p);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm ${
                i === active ? 'bg-accent/15' : ''
              }`}
            >
              {p.portraitUrl ? (
                <img src={p.portraitUrl} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-border/60 text-xs text-muted">
                  {p.nameEn.slice(0, 1)}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate">
                  {p.nameEn}
                  {p.nameKn ? <span className="text-muted"> · {p.nameKn}</span> : null}
                </span>
                {rolesLine(p) ? (
                  <span className="block truncate text-xs capitalize text-muted">{rolesLine(p)}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {personId ? (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-accent">
          <UserCheck className="h-3 w-3" /> Linked to existing person
        </p>
      ) : exactMatch ? (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-accent">
          <UserCheck className="h-3 w-3" /> Matches an existing person
        </p>
      ) : isNew ? (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-cinema">
          <UserPlus className="h-3 w-3" /> New — will be added to People on save
        </p>
      ) : null}
    </div>
  );
}
