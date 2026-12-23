import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useGalleries } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';

const CATS = ['', 'MOVIES', 'ACTORS', 'ACTRESSES', 'DIRECTORS', 'BEHIND_THE_SCENES', 'EVENTS', 'POSTERS', 'ARCHIVE'];

type Gallery = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  coverUrl?: string | null;
  category: string;
  _count?: { images: number };
};

export default function GalleryPage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const { data, isLoading, isError, refetch } = useGalleries({ category: category || undefined });
  const galleries = (data?.data ?? []) as Gallery[];

  return (
    <>
      <Seo title={`${t('nav.gallery')} | ಚಿತ್ರಪಟ`} path="/gallery" />
      <div className={`${container} py-10`}>
        <h1 className="font-kannada text-3xl font-semibold">{t('nav.gallery')}</h1>
        <div className="mt-6 flex gap-2 overflow-x-auto scrollbar-hide">
          {CATS.map((c) => (
            <button
              key={c || 'all'}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(params);
                if (c) next.set('category', c);
                else next.delete('category');
                setParams(next);
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs ${
                category === c ? 'border-accent bg-accent font-semibold text-[#14241c]' : 'border-border bg-surface text-muted'
              }`}
            >
              {c ? c.replaceAll('_', ' ') : 'All'}
            </button>
          ))}
        </div>
        {isLoading ? (
          <div className="mt-10 columns-2 gap-4 md:columns-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="mb-4 h-48 w-full break-inside-avoid" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
        ) : galleries.length === 0 ? (
          <EmptyState title={t('common.empty')} />
        ) : (
          <ul className="mt-10 columns-1 gap-4 sm:columns-2 lg:columns-3">
            {galleries.map((g) => (
              <li key={g.id} className="mb-4 break-inside-avoid">
                <Link to={`/gallery/${g.slug}`} className="group block overflow-hidden rounded-2xl bg-surface">
                  {g.coverUrl ? (
                    <img src={g.coverUrl} alt="" loading="lazy" className="w-full object-cover transition group-hover:scale-[1.02]" />
                  ) : null}
                  <div className="p-4">
                    <h2 className="font-kannada text-lg group-hover:text-accent">
                      {language === 'kn' ? g.titleKn || g.titleEn : g.titleEn}
                    </h2>
                    <p className="text-xs text-muted">
                      {g.category.replaceAll('_', ' ')}
                      {g._count ? ` · ${g._count.images} images` : ''}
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
