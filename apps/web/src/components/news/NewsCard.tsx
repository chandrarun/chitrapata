import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { formatRelative } from '../../lib/format.ts';
import { getEditorialLabel, getNewsCategoryLabel } from '../../lib/labels.ts';
import type { BuzzItem, EditorialLabel, NewsArticle } from '../../types/index.ts';
import { Badge } from '../common/Badge.tsx';

export type NewsLike = NewsArticle | BuzzItem;
export type NewsCardVariant = 'feature' | 'default' | 'horizontal' | 'minimal';

export interface NewsCardProps {
  article: NewsLike;
  variant?: NewsCardVariant;
  /** Omit to render a non-navigational card (used for buzz items with no detail page). */
  to?: string | null;
  eager?: boolean;
  className?: string;
}

export function EditorialLabels({ labels }: { labels: EditorialLabel[] }) {
  if (labels.length === 0) {
    return null;
  }
  return (
    <>
      {labels.map((label) => (
        <Badge key={label} variant={label === 'BREAKING' ? 'breaking' : 'accent'}>
          <span className="font-kannada tracking-normal">{getEditorialLabel(label)}</span>
        </Badge>
      ))}
    </>
  );
}

function Meta({ article, className }: { article: NewsLike; className?: string }) {
  return (
    <p className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted', className)}>
      <span className="font-kannada text-accent">{getNewsCategoryLabel(article.category)}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={article.publishedAt}>{formatRelative(article.publishedAt)}</time>
      <span aria-hidden="true">·</span>
      <span className="inline-flex items-center gap-1">
        <Clock size={11} aria-hidden="true" />
        {article.readingMinutes} ನಿ.
      </span>
    </p>
  );
}

function Wrapper({
  to,
  className,
  children,
  label,
}: {
  to?: string | null;
  className: string;
  children: ReactNode;
  label: string;
}) {
  if (to) {
    return (
      <Link to={to} className={className} aria-label={label}>
        {children}
      </Link>
    );
  }
  return <div className={className}>{children}</div>;
}

export function NewsCard({
  article,
  variant = 'default',
  to,
  eager = false,
  className,
}: NewsCardProps) {
  const href = to === null ? null : (to ?? `/news/${article.slug}`);
  const loading = eager ? 'eager' : 'lazy';

  if (variant === 'minimal') {
    return (
      <article className={cn('group', className)}>
        <Wrapper to={href} label={article.title} className="block py-4">
          <div className="flex items-start gap-1.5">
            <EditorialLabels labels={article.labels.slice(0, 1)} />
          </div>
          <h3 className="mt-2 text-[15px] leading-snug font-medium text-text transition-colors group-hover:text-accent">
            {article.title}
          </h3>
          <Meta article={article} className="mt-2" />
        </Wrapper>
      </article>
    );
  }

  if (variant === 'horizontal') {
    return (
      <article className={cn('group', className)}>
        <Wrapper to={href} label={article.title} className="flex gap-4 sm:gap-5">
          <div className="relative w-32 shrink-0 overflow-hidden rounded-lg border border-border/60 sm:w-44">
            <img
              src={article.image}
              alt={article.title}
              loading={loading}
              className="aspect-4/3 w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              <EditorialLabels labels={article.labels.slice(0, 2)} />
            </div>
            <h3 className="mt-2 text-[15px] leading-snug font-medium text-text transition-colors group-hover:text-accent sm:text-base">
              {article.title}
            </h3>
            <p className="mt-1.5 hidden text-sm leading-relaxed text-muted sm:line-clamp-2">
              {article.excerpt}
            </p>
            <Meta article={article} className="mt-2.5" />
          </div>
        </Wrapper>
      </article>
    );
  }

  if (variant === 'feature') {
    return (
      <article className={cn('group', className)}>
        <Wrapper to={href} label={article.title} className="block">
          <div className="relative overflow-hidden rounded-2xl border border-border/60">
            <img
              src={article.image}
              alt={article.title}
              loading={loading}
              className="aspect-16/10 w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
              <div className="flex flex-wrap gap-1.5">
                <EditorialLabels labels={article.labels} />
              </div>
              <h3 className="mt-3 font-display text-2xl leading-tight text-white sm:text-3xl">
                {article.title}
              </h3>
              <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-relaxed text-white/70">
                {article.excerpt}
              </p>
              <Meta article={article} className="mt-3 text-white/60" />
            </div>
          </div>
        </Wrapper>
      </article>
    );
  }

  return (
    <article className={cn('group', className)}>
      <Wrapper to={href} label={article.title} className="block">
        <div className="relative overflow-hidden rounded-xl border border-border/60">
          <img
            src={article.image}
            alt={article.title}
            loading={loading}
            className="aspect-16/9 w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
          />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <EditorialLabels labels={article.labels.slice(0, 2)} />
          </div>
        </div>
        <h3 className="mt-3.5 text-base leading-snug font-medium text-text transition-colors group-hover:text-accent">
          {article.title}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{article.excerpt}</p>
        <Meta article={article} className="mt-3" />
      </Wrapper>
    </article>
  );
}
