import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useSearch } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';
import { useSitePages } from '../lib/sitePages.ts';

export default function SearchPage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') ?? '';
  const [q, setQ] = useState(initial);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = new URLSearchParams(params);
      if (q.trim()) next.set('q', q.trim());
      else next.delete('q');
      setParams(next, { replace: true });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isFetching, isError } = useSearch(params.get('q') ?? '');
  const results = data?.data;
  const { isPathEnabled } = useSitePages();

  return (
    <>
      <Seo title={`${t('nav.search')} | ಚಿತ್ರಪಟ`} path="/search" />
      <div className={`${container} py-10`}>
        <h1 className="font-kannada text-3xl font-semibold">{t('nav.search')}</h1>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ಕಾಂತಾರ / Kantara / director name"
          className="mt-6 w-full rounded-full border border-border bg-surface px-5 py-3 outline-none focus:border-accent"
          autoFocus
        />

        {isFetching ? <Skeleton className="mt-8 h-40 w-full" /> : null}
        {isError ? <EmptyState title={t('common.error')} /> : null}

        {results ? (
          <div className="mt-10 space-y-10">
            {(
              [
                ['Movies', results.movies, '/movies/', 'title'] as const,
                ['Filmmaking', results.filmmaking ?? [], '/filmmaking/video/', 'filmmaking'] as const,
                ['Gallery', results.people, '/people/', 'person'] as const,
                ['News', results.news, '/news/', 'news'] as const,
                ['Galleries', results.gallery, '/gallery/', 'gallery'] as const,
              ] as const
            ).filter(([, , prefix]) => isPathEnabled(prefix)).map(([label, items, prefix, kind]) => (
              <section key={label}>
                <h2 className="text-sm uppercase tracking-widest text-accent">
                  {label} ({items.length})
                </h2>
                {items.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">{t('common.empty')}</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {items.map((item) => {
                      const row = item as {
                        slug: string;
                        title?: string;
                        titleEn?: string;
                        titleKn?: string;
                        nameEn?: string;
                        nameKn?: string;
                        headlineEn?: string;
                        headlineKn?: string;
                        departmentNameEn?: string | null;
                      };
                      const text =
                        kind === 'filmmaking'
                          ? row.title || row.titleEn || row.slug
                          : language === 'kn'
                            ? row.titleKn ||
                              row.nameKn ||
                              row.headlineKn ||
                              row.titleEn ||
                              row.nameEn ||
                              row.headlineEn
                            : row.titleEn ||
                              row.nameEn ||
                              row.headlineEn ||
                              row.titleKn ||
                              row.nameKn ||
                              row.headlineKn;
                      return (
                        <li key={row.slug}>
                          <Link to={`${prefix}${row.slug}`} className="font-kannada hover:text-accent">
                            {text}
                            {kind === 'filmmaking' && row.departmentNameEn ? (
                              <span className="ml-2 text-xs text-muted">{row.departmentNameEn}</span>
                            ) : null}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}
