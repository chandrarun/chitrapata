import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useNewsFeed } from '../api/hooks.ts';
import { container } from '../lib/layout.ts';
import { timeAgo } from '../lib/time.ts';

type RssItem = {
  id: string;
  title: string;
  link: string;
  publishedAt: string | null;
  source: string | null;
  imageUrl: string | null;
  summary: string | null;
};

export default function NewsPage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useNewsFeed(30);
  const items = (data?.data ?? []) as RssItem[];
  const source = (data as { meta?: { source?: string } } | undefined)?.meta?.source;
  const curated = source === 'news_agent';

  return (
    <>
      <Seo title={`${t('nav.news')} | Chitrapata`} path="/news" />
      <div className={`${container} py-10`}>
        <h1 className="font-kannada text-3xl font-semibold sm:text-4xl">{t('nav.news')}</h1>
        <p className="mt-2 text-sm text-muted">
          {curated
            ? 'Latest Kannada & Sandalwood stories from the Chitrapata News Agent'
            : 'Live Kannada & Sandalwood headlines (News Agent will curate after ingest)'}
        </p>

        {isLoading ? (
          <div className="mt-10 space-y-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
        ) : items.length === 0 ? (
          <EmptyState title={t('common.empty')} />
        ) : (
          <ul className="mt-10 divide-y divide-border rounded-xl border border-border bg-surface">
            {items.map((item) => {
              const external = /^https?:\/\//i.test(item.link);
              const inner = (
                <>
                  <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-surface-2 sm:h-24 sm:w-36">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] uppercase tracking-wider text-muted">
                        News
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] uppercase tracking-wider text-accent">
                      {[item.source, timeAgo(item.publishedAt)].filter(Boolean).join(' · ')}
                    </p>
                    <h2 className="mt-1 text-base font-semibold leading-snug text-text sm:text-lg">{item.title}</h2>
                    {item.summary ? (
                      <p className="mt-1 line-clamp-2 text-sm text-muted">{item.summary}</p>
                    ) : null}
                  </div>
                </>
              );
              return (
                <li key={item.id}>
                  {external ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noreferrer"
                      className="flex gap-4 p-4 transition hover:bg-surface-2"
                    >
                      {inner}
                    </a>
                  ) : (
                    <Link to={item.link} className="flex gap-4 p-4 transition hover:bg-surface-2">
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
