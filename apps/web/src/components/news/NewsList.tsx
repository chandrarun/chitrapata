import { Newspaper } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import { EmptyState } from '../common/EmptyState.tsx';
import { ArticleListSkeleton, Skeleton } from '../common/Skeleton.tsx';
import { NewsCard } from './NewsCard.tsx';
import type { NewsCardVariant, NewsLike } from './NewsCard.tsx';

export interface NewsListProps {
  articles: NewsLike[];
  variant?: NewsCardVariant;
  layout?: 'stack' | 'grid';
  loading?: boolean;
  skeletonCount?: number;
  linkTo?: (article: NewsLike) => string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

export function NewsList({
  articles,
  variant = 'horizontal',
  layout = 'stack',
  loading = false,
  skeletonCount = 4,
  linkTo,
  emptyTitle = 'ಸುದ್ದಿ ಸಿಗಲಿಲ್ಲ',
  emptyDescription = 'ಬೇರೆ ವಿಭಾಗ ಅಥವಾ ಹುಡುಕಾಟ ಪದವನ್ನು ಪ್ರಯತ್ನಿಸಿ.',
  className,
}: NewsListProps) {
  if (loading) {
    return layout === 'grid' ? (
      <div className={cn('grid gap-8 sm:grid-cols-2 lg:grid-cols-3', className)}>
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <div key={index} className="space-y-3">
            <Skeleton className="aspect-16/9 w-full rounded-xl" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
    ) : (
      <ArticleListSkeleton count={skeletonCount} />
    );
  }

  if (articles.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        icon={<Newspaper size={22} aria-hidden="true" />}
      />
    );
  }

  return (
    <ul
      className={cn(
        layout === 'grid'
          ? 'grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3'
          : 'divide-y divide-border/50',
        className,
      )}
    >
      {articles.map((article, index) => (
        <li key={article.id} className={layout === 'stack' ? 'py-5 first:pt-0 last:pb-0' : undefined}>
          <NewsCard
            article={article}
            variant={variant}
            to={linkTo ? linkTo(article) : undefined}
            eager={index < 3}
          />
        </li>
      ))}
    </ul>
  );
}
