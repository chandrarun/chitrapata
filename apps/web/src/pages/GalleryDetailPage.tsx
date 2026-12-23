import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useGallery } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';

type GalleryDetail = {
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  images: { id: string; src: string; captionEn?: string | null; credit?: string | null }[];
};

export default function GalleryDetailPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { data, isLoading, isError, refetch } = useGallery(slug);
  const gallery = data?.data as GalleryDetail | undefined;
  const [index, setIndex] = useState<number | null>(null);

  if (isLoading) return <div className={`${container} py-10`}><Skeleton className="h-80 w-full" /></div>;
  if (isError || !gallery) {
    return <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />;
  }

  const title = language === 'kn' ? gallery.titleKn || gallery.titleEn : gallery.titleEn;
  const current = index !== null ? gallery.images[index] : null;

  return (
    <>
      <Seo title={`${title} | ಚಿತ್ರಪಟ`} path={`/gallery/${gallery.slug}`} />
      <div className={`${container} py-10`}>
        <h1 className="font-kannada text-3xl font-semibold">{title}</h1>
        <div className="mt-8 columns-1 gap-3 sm:columns-2 lg:columns-3">
          {gallery.images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              className="mb-3 block w-full break-inside-avoid overflow-hidden rounded-xl"
              onClick={() => setIndex(i)}
            >
              <img src={img.src} alt={img.captionEn ?? ''} loading="lazy" className="w-full object-cover" />
            </button>
          ))}
        </div>
      </div>

      {current && index !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4"
          onClick={() => setIndex(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIndex(null);
            if (e.key === 'ArrowRight') setIndex((index + 1) % gallery.images.length);
            if (e.key === 'ArrowLeft') setIndex((index - 1 + gallery.images.length) % gallery.images.length);
          }}
        >
          <button type="button" className="absolute top-4 right-4 text-white" aria-label="Close" onClick={() => setIndex(null)}>
            <X />
          </button>
          <button
            type="button"
            className="absolute left-4 text-white"
            aria-label="Previous"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((index - 1 + gallery.images.length) % gallery.images.length);
            }}
          >
            <ChevronLeft />
          </button>
          <img
            src={current.src}
            alt={current.captionEn ?? ''}
            className="max-h-[85vh] max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="absolute right-4 text-white"
            aria-label="Next"
            onClick={(e) => {
              e.stopPropagation();
              setIndex((index + 1) % gallery.images.length);
            }}
          >
            <ChevronRight />
          </button>
          <p className="absolute bottom-6 left-1/2 max-w-lg -translate-x-1/2 text-center text-sm text-white/80">
            {current.captionEn}
            {current.credit ? ` · ${current.credit}` : ''}
          </p>
        </div>
      ) : null}
    </>
  );
}
