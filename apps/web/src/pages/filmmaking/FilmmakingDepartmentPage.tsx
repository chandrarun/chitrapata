import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import { VideoLibraryCard } from '../../components/filmmaking/VideoLibraryCard.tsx';
import { FilmmakingVideoModal } from '../../components/filmmaking/FilmmakingVideoModal.tsx';
import {
  LanguageFilter,
  languageName,
  parseLanguageParam,
} from '../../components/filmmaking/LanguageFilter.tsx';
import {
  useFilmmakingDepartment,
  useFilmmakingDepartmentVideos,
  useFilmmakingDepartments,
  useFilmmakingVideo,
  type FilmmakingVideoCard,
} from '../../api/filmmakingHooks.ts';
import { container } from '../../lib/layout.ts';
import { cn } from '../../lib/cn.ts';

const PAGE_SIZE = 20;

export default function FilmmakingDepartmentPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const topic = params.get('topic') ?? '';
  const language = parseLanguageParam(params.get('language'));
  const sort = params.get('sort') === 'newest' ? 'newest' : 'recommended';
  const page = Math.max(1, Number(params.get('page') || '1') || 1);
  const [topicsOpen, setTopicsOpen] = useState(Boolean(topic));

  const [searchDraft, setSearchDraft] = useState(search);
  const [activeVideo, setActiveVideo] = useState<FilmmakingVideoCard | null>(null);

  const deptQuery = useFilmmakingDepartment(slug, language || undefined);
  const deptsQuery = useFilmmakingDepartments(language || undefined);
  const videosQuery = useFilmmakingDepartmentVideos(slug, {
    page: String(page),
    limit: String(PAGE_SIZE),
    search: search || undefined,
    topic: topic || undefined,
    language: language || undefined,
    sort,
  });
  const modalVideoQuery = useFilmmakingVideo(activeVideo?.slug);

  const dept = deptQuery.data?.data;
  const videos = videosQuery.data?.data;
  const otherDepts = deptsQuery.data?.data ?? [];
  const totalPages = useMemo(() => {
    if (!videos) return 1;
    return Math.max(1, Math.ceil(videos.total / videos.limit));
  }, [videos]);

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const modalDetail = modalVideoQuery.data?.data;

  return (
    <>
      <Seo
        title={dept?.nameEn ?? 'Department'}
        description={dept?.descriptionEn ?? 'Filmmaking learning department'}
        path={slug ? `/filmmaking/${slug}` : '/filmmaking'}
      />

      <div className={`${container} py-8 sm:py-12`}>
        {otherDepts.length > 0 ? (
          <nav
            aria-label="Departments"
            className="mb-6 -mx-1 overflow-x-auto scrollbar-hide sm:hidden"
          >
            <ul className="flex gap-2 px-1 pb-1">
              {otherDepts.map((d) => (
                <li key={d.id} className="shrink-0">
                  <Link
                    to={`/filmmaking/${d.slug}${language ? `?language=${language.toLowerCase()}` : ''}`}
                    className={cn(
                      'inline-flex rounded-full border px-3 py-1.5 text-xs transition',
                      d.slug === slug
                        ? 'border-accent bg-accent font-semibold text-[#14241c]'
                        : 'border-border bg-surface text-muted hover:border-accent/50 hover:text-text',
                    )}
                  >
                    {d.nameEn}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {deptQuery.isLoading ? (
          <Skeleton className="h-28 w-full max-w-2xl rounded-xl" />
        ) : deptQuery.isError || !dept ? (
          <EmptyState
            title="Department not found"
            description="This department may be inactive or the link is incorrect."
            actionLabel="Back to Filmmaking"
            onAction={() => void navigate('/filmmaking')}
          />
        ) : (
          <>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-accent">
              <Link to="/filmmaking" className="hover:underline">
                Filmmaking
              </Link>
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{dept.nameEn}</h1>
            {dept.descriptionEn ? (
              <p className="mt-3 max-w-2xl text-muted">{dept.descriptionEn}</p>
            ) : null}
            {dept.approvedCount != null ? (
              <p className="mt-2 text-sm text-muted">
                {dept.approvedCount} {dept.approvedCount === 1 ? 'tutorial' : 'tutorials'}
              </p>
            ) : null}

            <form
              className="mt-8"
              onSubmit={(e) => {
                e.preventDefault();
                setFilter('q', searchDraft.trim());
              }}
            >
              <input
                type="search"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Search videos…"
                aria-label="Search videos"
                className="w-full rounded-full border border-border bg-surface px-5 py-3 text-sm outline-none focus:border-accent"
              />
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted">Browse</span>
              {(
                [
                  { id: 'recommended', label: 'Recommended' },
                  { id: 'newest', label: 'Latest' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilter('sort', opt.id === 'recommended' ? '' : opt.id)}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs transition',
                    sort === opt.id
                      ? 'border-accent bg-accent font-semibold text-[#14241c]'
                      : 'border-border bg-surface text-muted hover:border-accent/50',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <LanguageFilter
              className="mt-3"
              value={language}
              onChange={(value) => setFilter('language', value.toLowerCase())}
            />

            {dept.topics.length > 0 ? (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setTopicsOpen((o) => !o)}
                  className="text-xs text-muted underline-offset-2 hover:text-accent hover:underline"
                  aria-expanded={topicsOpen}
                >
                  {topicsOpen ? 'Hide topic filter' : 'Filter by topic'}
                  {topic ? ` · ${dept.topics.find((t) => t.slug === topic)?.nameEn ?? topic}` : ''}
                </button>
                {topicsOpen ? (
                  <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-hide">
                    <button
                      type="button"
                      onClick={() => setFilter('topic', '')}
                      className={cn(
                        'shrink-0 rounded-full border px-3 py-1.5 text-xs transition',
                        !topic
                          ? 'border-accent bg-accent font-semibold text-[#14241c]'
                          : 'border-border bg-surface text-muted hover:border-accent/50',
                      )}
                    >
                      All topics
                    </button>
                    {dept.topics.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setFilter('topic', t.slug)}
                        className={cn(
                          'shrink-0 rounded-full border px-3 py-1.5 text-xs transition',
                          topic === t.slug
                            ? 'border-accent bg-accent font-semibold text-[#14241c]'
                            : 'border-border bg-surface text-muted hover:border-accent/50',
                        )}
                      >
                        {t.nameEn}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {videosQuery.isLoading ? (
              <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-video w-full rounded-xl" />
                ))}
              </div>
            ) : videosQuery.isError ? (
              <div className="mt-10">
                <EmptyState
                  title="Could not load videos"
                  actionLabel="Retry"
                  onAction={() => void videosQuery.refetch()}
                />
              </div>
            ) : !videos?.items.length ? (
              <div className="mt-10">
                {language ? (
                  <EmptyState
                    title={`No ${languageName(language)} tutorials here yet`}
                    description="Try another language or show all languages."
                    actionLabel="Show all languages"
                    onAction={() => setFilter('language', '')}
                  />
                ) : (
                  <EmptyState
                    title="No videos yet"
                    description="Tutorials for this department will appear here."
                  />
                )}
              </div>
            ) : (
              <>
                <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {videos.items.map((v) => (
                    <li key={v.id}>
                      <VideoLibraryCard
                        title={v.title}
                        thumbnailUrl={v.thumbnailUrl}
                        channelName={v.channelName}
                        departmentName={v.departments[0]?.nameEn ?? dept.nameEn}
                        language={v.language}
                        onOpen={() => setActiveVideo(v)}
                      />
                    </li>
                  ))}
                </ul>

                {totalPages > 1 ? (
                  <div className="mt-10 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setFilter('page', String(page - 1))}
                      className="rounded-lg border border-border px-4 py-2 text-sm text-muted transition enabled:hover:border-accent enabled:hover:text-accent disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <span className="text-sm text-muted">
                      {page} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setFilter('page', String(page + 1))}
                      className="rounded-lg border border-border px-4 py-2 text-sm text-muted transition enabled:hover:border-accent enabled:hover:text-accent disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </>
        )}
      </div>

      <FilmmakingVideoModal
        open={Boolean(activeVideo)}
        onClose={() => setActiveVideo(null)}
        title={modalDetail?.title ?? activeVideo?.title ?? ''}
        embedUrl={modalDetail?.embedUrl}
        videoUrl={modalDetail?.videoUrl}
        channelName={modalDetail?.channelName ?? activeVideo?.channelName}
        platform={modalDetail?.platform}
      />
    </>
  );
}
