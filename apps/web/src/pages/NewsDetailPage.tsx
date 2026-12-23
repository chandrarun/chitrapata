import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useNewsArticle } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';

type Article = {
  slug: string;
  headlineEn: string;
  headlineKn?: string | null;
  summaryEn?: string | null;
  summaryKn?: string | null;
  bodyEn?: string | null;
  bodyKn?: string | null;
  imageUrl?: string | null;
  category: string;
  publishedAt: string;
  sourceUrl?: string | null;
  source?: { name: string } | null;
  movie?: { slug: string; titleEn: string; titleKn?: string | null } | null;
  people?: { person: { slug: string; nameEn: string; nameKn?: string | null } }[];
};

export default function NewsDetailPage() {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const { data, isLoading, isError, refetch } = useNewsArticle(slug);
  const article = data?.data as Article | undefined;

  if (isLoading) return <div className={`${container} py-10`}><Skeleton className="h-80 w-full" /></div>;
  if (isError || !article) {
    return <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />;
  }

  const headline = language === 'kn' ? article.headlineKn || article.headlineEn : article.headlineEn;
  const body = language === 'kn' ? article.bodyKn || article.bodyEn : article.bodyEn || article.bodyKn;

  return (
    <>
      <Seo title={`${headline} | ಚಿತ್ರಪಟ`} description={article.summaryEn ?? undefined} path={`/news/${article.slug}`} image={article.imageUrl ?? undefined} />
      <article className={`${container} max-w-3xl py-10`}>
        <p className="text-xs uppercase tracking-widest text-accent">{article.category}</p>
        <h1 className="mt-3 font-kannada text-3xl font-semibold sm:text-4xl">{headline}</h1>
        <p className="mt-3 text-sm text-muted">{new Date(article.publishedAt).toLocaleString()}</p>
        {article.imageUrl ? <img src={article.imageUrl} alt="" className="mt-8 w-full rounded-2xl object-cover" /> : null}
        <p className="mt-8 text-lg text-muted">{language === 'kn' ? article.summaryKn || article.summaryEn : article.summaryEn}</p>
        <div className="prose prose-invert mt-8 max-w-none whitespace-pre-wrap leading-relaxed">{body}</div>
        {article.source ? (
          <p className="mt-10 text-sm text-muted">
            Source: {article.source.name}
            {article.sourceUrl ? (
              <>
                {' · '}
                <a href={article.sourceUrl} className="text-accent" target="_blank" rel="noreferrer">
                  Link
                </a>
              </>
            ) : null}
          </p>
        ) : null}
        {article.movie ? (
          <p className="mt-4">
            Related movie:{' '}
            <Link to={`/movies/${article.movie.slug}`} className="text-accent">
              {language === 'kn' ? article.movie.titleKn || article.movie.titleEn : article.movie.titleEn}
            </Link>
          </p>
        ) : null}
      </article>
    </>
  );
}
