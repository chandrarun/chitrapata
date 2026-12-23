import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { container } from '../../lib/layout.ts';
import { apiGet } from '../../api/client.ts';

type AdminPerson = {
  id: string;
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  portraitUrl?: string | null;
  roles?: { profession: string }[];
  _count?: { galleryImages: number; castCredits: number };
};

type PeopleResponse = {
  data: AdminPerson[];
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
};

export default function AdminGalleryPeoplePage() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(q.trim()), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const people = useQuery({
    queryKey: ['admin-people', 'all', debounced],
    queryFn: async () => {
      const first = await apiGet<PeopleResponse>(
        `/admin/people?page=1&pageSize=2000${debounced ? `&q=${encodeURIComponent(debounced)}` : ''}`,
      );
      const totalPages = first.pagination?.totalPages ?? 1;
      if (totalPages <= 1) return first;

      const rest: AdminPerson[] = [];
      for (let page = 2; page <= totalPages; page += 1) {
        const batch = await apiGet<PeopleResponse>(
          `/admin/people?page=${page}&pageSize=2000${debounced ? `&q=${encodeURIComponent(debounced)}` : ''}`,
        );
        rest.push(...batch.data);
      }
      const seen = new Set(first.data.map((p) => p.id));
      const merged = [...first.data, ...rest.filter((p) => !seen.has(p.id))];
      return {
        data: merged,
        pagination: {
          page: 1,
          pageSize: merged.length,
          total: first.pagination?.total ?? merged.length,
          totalPages: 1,
        },
      };
    },
  });

  const rows = people.data?.data ?? [];
  const total = people.data?.pagination?.total ?? rows.length;

  return (
    <>
      <Seo title="Gallery · Actors | Admin" path="/admin/gallery" />
      <div className={`${container} py-10`}>
        <p className="font-kannada text-sm text-accent">ಚಿತ್ರಪಟ · Admin</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-kannada text-3xl font-semibold sm:text-4xl">Gallery</h1>
            <p className="mt-2 max-w-xl text-muted">
              Upload photos for each actor or actress. They appear in the Photos section on their
              public profile.
            </p>
            {total > 0 ? (
              <p className="mt-2 text-sm tabular-nums text-muted">
                {rows.length.toLocaleString()}
                {rows.length !== total ? ` of ${total.toLocaleString()}` : ''} people
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link to="/admin" className="text-muted hover:text-accent">
              Movies
            </Link>
            <Link to="/admin/scripts" className="text-muted hover:text-accent">
              Scripts
            </Link>
            <Link to="/admin/intelligence" className="text-muted hover:text-accent">
              Run Agents
            </Link>
            <Link to="/admin/agents" className="text-muted hover:text-accent">
              Agents
            </Link>
          </div>
        </div>

        <div className="mt-8">
          <label className="block text-xs font-medium uppercase tracking-wider text-muted" htmlFor="admin-people-q">
            Search people
          </label>
          <input
            id="admin-people-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name…"
            className="mt-1.5 w-full max-w-md rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
          />
        </div>

        {people.isLoading ? (
          <ul className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="aspect-3/4 w-full rounded-xl" />
            ))}
          </ul>
        ) : rows.length === 0 ? (
          <p className="mt-10 text-sm text-muted">No people found.</p>
        ) : (
          <ul className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {rows.map((p) => (
              <li key={p.id}>
                <Link
                  to={`/admin/gallery/${p.slug}`}
                  className="group block overflow-hidden rounded-xl border border-border bg-surface transition hover:border-accent/50"
                >
                  <div className="aspect-3/4 bg-surface-2">
                    {p.portraitUrl ? (
                      <img
                        src={p.portraitUrl}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-wider text-muted">
                        No photo
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="truncate font-medium group-hover:text-accent">{p.nameEn}</p>
                    <p className="mt-1 text-[11px] text-muted">
                      {(p._count?.galleryImages ?? 0).toLocaleString()} photos ·{' '}
                      {(p._count?.castCredits ?? 0).toLocaleString()} films
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
