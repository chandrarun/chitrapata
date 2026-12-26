import { Clapperboard } from 'lucide-react';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import { DepartmentCard } from '../../components/filmmaking/DepartmentCard.tsx';
import { VideoLibraryCard } from '../../components/filmmaking/VideoLibraryCard.tsx';
import {
  useFilmmakingDepartments,
  useFilmmakingVideos,
} from '../../api/filmmakingHooks.ts';
import {
  LanguageFilter,
  languageName,
  parseLanguageParam,
} from '../../components/filmmaking/LanguageFilter.tsx';
import { container } from '../../lib/layout.ts';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

export default function FilmmakingHubPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const language = parseLanguageParam(params.get('language'));
  const { data, isLoading, isError, refetch } = useFilmmakingDepartments(language || undefined);
  const featured = useFilmmakingVideos({
    limit: '8',
    sort: 'recommended',
    language: language || undefined,
  });

  const setLanguage = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('language', value.toLowerCase());
    else next.delete('language');
    setParams(next, { replace: true });
  };
  const departments = data?.data ?? [];
  const featuredItems = featured.data?.data?.items ?? [];

  return (
    <>
      <Seo
        title="Filmmaking"
        description="Learn the craft of cinema — story, screenplay, cinematography, music, production, editing, colour grading, VFX and direction."
        path="/filmmaking"
      />

      <section className="relative overflow-hidden border-b border-border">
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(212,175,55,0.12),_transparent_55%),linear-gradient(180deg,#0c1210_0%,#0a0a0a_100%)]"
          aria-hidden
        />
        <div className={`relative ${container} py-14 sm:py-16`}>
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.28em] text-accent">
            <Clapperboard size={14} aria-hidden />
            Filmmaking
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-bold tracking-tight text-text sm:text-5xl lg:text-6xl">
            Learn the craft of cinema
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
            Hand-picked tutorials for every department of filmmaking, from the first story idea to the
            final colour grade.
          </p>
          <p className="mt-4 max-w-xl text-xs leading-relaxed text-muted/90">
            Independent learning hub — not affiliated with or endorsed by linked creators. Linked videos
            play on YouTube/Vimeo via the official player. Corrections or removal requests:{' '}
            <Link to="/contact" className="text-accent hover:underline">
              Contact
            </Link>
            .
          </p>
        </div>
      </section>

      <div className={`${container} py-10 sm:py-12`}>
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <span className="text-xs text-muted">Watch in</span>
          <LanguageFilter value={language} onChange={setLanguage} />
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-2xl" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            title="Could not load departments"
            actionLabel="Retry"
            onAction={() => void refetch()}
          />
        ) : departments.length === 0 ? (
          language ? (
            <EmptyState
              title={`No ${languageName(language)} tutorials yet`}
              description="Try another language or show all languages."
              actionLabel="Show all languages"
              onAction={() => setLanguage('')}
            />
          ) : (
            <EmptyState
              title="Departments coming soon"
              description="The learning library is being prepared. Check back shortly."
            />
          )
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {departments.map((d) => (
              <li key={d.id}>
                <DepartmentCard
                  slug={d.slug}
                  title={d.nameEn}
                  description={d.descriptionEn}
                  approvedCount={d.approvedCount}
                  icon={d.icon}
                  language={language || undefined}
                />
              </li>
            ))}
          </ul>
        )}

        {!featured.isLoading && featuredItems.length > 0 ? (
          <section className="mt-14 border-t border-border pt-12">
            <h2 className="text-xl font-bold tracking-tight text-text sm:text-2xl">
              Featured learning
            </h2>
            <p className="mt-2 max-w-xl text-sm text-muted">
              A small selection of tutorials across the craft.
            </p>
            <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featuredItems.map((v) => (
                <li key={v.id}>
                  <VideoLibraryCard
                    title={v.title}
                    thumbnailUrl={v.thumbnailUrl}
                    channelName={v.channelName}
                    departmentName={v.departments[0]?.nameEn}
                    language={v.language}
                    onOpen={() => void navigate(`/filmmaking/video/${v.slug}`)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
