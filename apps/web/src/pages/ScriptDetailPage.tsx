import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { PdfViewer } from '../components/scripts/PdfViewer.tsx';
import { useScript } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';

type ScriptDetail = {
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  summaryEn?: string | null;
  summaryKn?: string | null;
  pdfUrl: string;
  type: string;
  year?: number | null;
  writers?: string | null;
  pageCount?: number | null;
  language?: string | null;
  movie?: { slug: string; titleEn: string; titleKn?: string | null; year?: number | null } | null;
};

export default function ScriptDetailPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { data, isLoading, isError, refetch } = useScript(slug);
  const script = data?.data as ScriptDetail | undefined;

  if (isLoading) {
    return (
      <div className={`${container} py-10`}>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-8 h-[70vh] w-full" />
      </div>
    );
  }

  if (isError || !script) {
    return <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />;
  }

  const title = language === 'kn' ? script.titleKn || script.titleEn : script.titleEn;
  const summary = language === 'kn' ? script.summaryKn || script.summaryEn : script.summaryEn;

  return (
    <>
      <Seo title={`${title} | ಚಿತ್ರಪಟ`} description={summary ?? undefined} path={`/scripts/${script.slug}`} />
      <div className={`${container} py-8 sm:py-10`}>
        <Link
          to="/scripts"
          className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-accent"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('nav.scripts')}
        </Link>

        <header className="mt-6 max-w-3xl">
          <p className="text-xs uppercase tracking-[0.2em] text-accent">{t(`scripts.types.${script.type}`)}</p>
          <h1 className="mt-2 font-kannada text-3xl font-semibold sm:text-4xl">{title}</h1>
          {summary ? <p className="mt-3 text-muted">{summary}</p> : null}
          <p className="mt-4 text-sm text-muted">
            {[script.writers, script.year, script.pageCount ? t('scripts.pages', { count: script.pageCount }) : null]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {script.movie ? (
            <p className="mt-2 text-sm">
              {t('scripts.relatedFilm')}{' '}
              <Link to={`/movies/${script.movie.slug}`} className="text-accent hover:underline">
                {language === 'kn' ? script.movie.titleKn || script.movie.titleEn : script.movie.titleEn}
              </Link>
            </p>
          ) : null}
        </header>

        <div className="mt-8">
          <PdfViewer src={script.pdfUrl} title={title} />
        </div>
      </div>
    </>
  );
}
