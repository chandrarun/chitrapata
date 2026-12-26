import { Link, useParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { Seo } from '../../components/common/Seo.tsx';
import { Skeleton } from '../../components/common/Skeleton.tsx';
import { EmptyState } from '../../components/common/EmptyState.tsx';
import {
  isSafeEmbedUrl,
  uploadedVideoSrc,
} from '../../components/filmmaking/FilmmakingVideoModal.tsx';
import { useFilmmakingVideo } from '../../api/filmmakingHooks.ts';
import { container } from '../../lib/layout.ts';

function formatLanguage(lang?: string | null): string {
  if (!lang) return '';
  return lang
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

function formatDuration(seconds?: number | null): string | null {
  if (seconds == null || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function FilmmakingVideoPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading, isError, refetch } = useFilmmakingVideo(slug);
  const video = data?.data;
  const uploadSrc = video ? uploadedVideoSrc(video.platform, video.videoUrl) : null;
  const safeEmbed =
    video && !uploadSrc && isSafeEmbedUrl(video.embedUrl) ? video.embedUrl! : null;

  if (isLoading) {
    return (
      <div className={`${container} py-10`}>
        <Skeleton className="aspect-video w-full max-w-4xl rounded-xl" />
        <Skeleton className="mt-6 h-10 w-2/3" />
      </div>
    );
  }

  if (isError || !video) {
    return (
      <div className={`${container} py-10`}>
        <EmptyState
          title="Video not found"
          description="This video may be unavailable or not yet approved."
          actionLabel="Retry"
          onAction={() => void refetch()}
        />
      </div>
    );
  }

  const meta = [
    video.channelName,
    formatLanguage(video.language),
    formatDuration(video.durationSeconds),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Seo
        title={video.title}
        description={video.descriptionEn || video.description || 'Filmmaking educational video'}
        image={video.thumbnailUrl ?? undefined}
        path={`/filmmaking/video/${video.slug}`}
      />

      <div className={`${container} py-8 sm:py-12`}>
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-accent">
          <Link to="/filmmaking" className="hover:underline">
            Filmmaking
          </Link>
          {video.departments[0] ? (
            <>
              {' · '}
              <Link to={`/filmmaking/${video.departments[0].slug}`} className="hover:underline">
                {video.departments[0].nameEn}
              </Link>
            </>
          ) : null}
        </p>

        <div className="mt-6 overflow-hidden rounded-xl bg-black ring-1 ring-border sm:rounded-2xl">
          <div className="aspect-video w-full">
            {uploadSrc ? (
              <video
                src={uploadSrc}
                poster={video.thumbnailUrl ?? undefined}
                controls
                playsInline
                preload="metadata"
                className="h-full w-full"
              />
            ) : safeEmbed ? (
              <iframe
                title={video.title}
                src={safeEmbed}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted">
                Playback embed is unavailable for this video.
              </div>
            )}
          </div>
        </div>

        <h1 className="mt-6 text-2xl font-bold tracking-tight sm:text-3xl">{video.title}</h1>
        {meta ? <p className="mt-2 text-sm text-muted">{meta}</p> : null}

        {video.departments.length > 0 || video.topics.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {video.departments.map((d) => (
              <Link
                key={d.id}
                to={`/filmmaking/${d.slug}`}
                className="rounded-full border border-border px-3 py-1 text-xs text-muted transition hover:border-accent hover:text-accent"
              >
                {d.nameEn}
              </Link>
            ))}
            {video.topics.map((t) => (
              <span
                key={t.id}
                className="rounded-full border border-border/60 bg-surface px-3 py-1 text-xs text-muted"
              >
                {t.nameEn}
              </span>
            ))}
          </div>
        ) : null}

        {(video.descriptionEn || video.description) && (
          <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
            {video.descriptionEn || video.description}
          </p>
        )}

        <div className="mt-6 space-y-2 text-sm text-muted">
          {video.channelName ? (
            <p>
              Source:{' '}
              {video.channelUrl ? (
                <a
                  href={video.channelUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  {video.channelName}
                </a>
              ) : (
                video.channelName
              )}
            </p>
          ) : null}
          {video.videoUrl && !uploadSrc ? (
            <a
              href={video.videoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-accent hover:underline"
            >
              Watch on original platform
              <ExternalLink size={14} aria-hidden />
            </a>
          ) : null}
          <p className="text-xs">
            {uploadSrc
              ? 'Hosted on Chitrapata. '
              : 'Chitrapata is independent and does not claim creator endorsement. Official player only — we do not rehost videos. '}
            <Link to="/contact" className="text-accent hover:underline">
              Report a problem
            </Link>
            .
          </p>
        </div>
      </div>
    </>
  );
}
