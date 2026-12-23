import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { useScripts } from '../api/hooks.ts';
import { useLanguageStore } from '../stores/languageStore.ts';
import { container } from '../lib/layout.ts';

const TYPES = ['', 'SCREENPLAY', 'DIALOGUE', 'TREATMENT', 'SYNOPSIS', 'OTHER'];

type ScriptRow = {
  id: string;
  slug: string;
  titleEn: string;
  titleKn?: string | null;
  summaryEn?: string | null;
  summaryKn?: string | null;
  type: string;
  year?: number | null;
  writers?: string | null;
  pageCount?: number | null;
  movie?: { slug: string; titleEn: string; titleKn?: string | null } | null;
};

export default function ScriptsPage() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const [params, setParams] = useSearchParams();
  const type = params.get('type') ?? '';
  const q = params.get('q') ?? '';
  const { data, isLoading, isError, refetch } = useScripts({
    type: type || undefined,
    q: q || undefined,
  });
  const scripts = (data?.data ?? []) as ScriptRow[];

  return (
    <>
      <Seo title={`${t('nav.scripts')} | ಚಿತ್ರಪಟ`} description={t('scripts.subtitle')} path="/scripts" />
      <div className={`${container} py-10`}>
        <p className="text-xs uppercase tracking-[0.2em] text-accent">{t('scripts.eyebrow')}</p>
        <h1 className="mt-2 font-kannada text-3xl font-semibold sm:text-4xl">{t('nav.scripts')}</h1>
        <p className="mt-3 max-w-2xl text-muted">{t('scripts.subtitle')}</p>

        <form
          className="mt-8"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const next = new URLSearchParams(params);
            const value = String(fd.get('q') ?? '');
            if (value) next.set('q', value);
            else next.delete('q');
            setParams(next);
          }}
        >
          <input
            name="q"
            defaultValue={q}
            placeholder={t('scripts.searchPlaceholder')}
            className="w-full rounded-full border border-border bg-surface px-5 py-3 text-sm outline-none focus:border-accent"
          />
        </form>

        <div className="mt-4 flex gap-2 overflow-x-auto scrollbar-hide">
          {TYPES.map((c) => (
            <button
              key={c || 'all'}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(params);
                if (c) next.set('type', c);
                else next.delete('type');
                setParams(next);
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs ${
                type === c ? 'border-accent bg-accent font-semibold text-[#14241c]' : 'border-border bg-surface text-muted'
              }`}
            >
              {c ? t(`scripts.types.${c}`) : t('scripts.allTypes')}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="mt-10 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState title={t('common.error')} actionLabel={t('common.retry')} onAction={() => void refetch()} />
        ) : scripts.length === 0 ? (
          <EmptyState title={t('common.empty')} />
        ) : (
          <ul className="mt-10 divide-y divide-border border-y border-border">
            {scripts.map((s) => {
              const title = language === 'kn' ? s.titleKn || s.titleEn : s.titleEn;
              const summary = language === 'kn' ? s.summaryKn || s.summaryEn : s.summaryEn;
              return (
                <li key={s.id}>
                  <Link
                    to={`/scripts/${s.slug}`}
                    className="group flex gap-4 py-5 transition hover:bg-surface/80"
                  >
                    <span className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-accent transition group-hover:bg-accent/15">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] uppercase tracking-widest text-accent">{t(`scripts.types.${s.type}`)}</p>
                      <h2 className="mt-1 font-kannada text-xl font-medium group-hover:text-cinema">{title}</h2>
                      {summary ? <p className="mt-1 line-clamp-2 text-sm text-muted">{summary}</p> : null}
                      <p className="mt-2 text-xs text-muted">
                        {[s.writers, s.year, s.pageCount ? t('scripts.pages', { count: s.pageCount }) : null]
                          .filter(Boolean)
                          .join(' · ')}
                        {s.movie
                          ? ` · ${language === 'kn' ? s.movie.titleKn || s.movie.titleEn : s.movie.titleEn}`
                          : ''}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
