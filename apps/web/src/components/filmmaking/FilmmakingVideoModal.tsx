import { useEffect, useId, useRef } from 'react';
import { ExternalLink, X } from 'lucide-react';

export interface FilmmakingVideoModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  embedUrl?: string | null;
  videoUrl?: string | null;
  channelName?: string | null;
  platform?: string | null;
}

/** Admin-uploaded tutorials are only ever served from our own `/api/uploads/filmmaking/` path. */
export function uploadedVideoSrc(
  platform: string | null | undefined,
  videoUrl: string | null | undefined,
): string | null {
  if (platform !== 'UPLOAD' || !videoUrl) return null;
  return videoUrl.startsWith('/api/uploads/filmmaking/') && !videoUrl.includes('..') ? videoUrl : null;
}

/** Only allow official YouTube (incl. privacy-enhanced) and Vimeo player hosts. */
export function isSafeEmbedUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (
      (host === 'youtube.com' || host === 'youtube-nocookie.com') &&
      u.pathname.startsWith('/embed/')
    ) {
      return true;
    }
    if (host === 'player.vimeo.com' && u.pathname.startsWith('/video/')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function FilmmakingVideoModal({
  open,
  onClose,
  title,
  embedUrl,
  videoUrl,
  channelName,
  platform,
}: FilmmakingVideoModalProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const uploadSrc = uploadedVideoSrc(platform, videoUrl);
  const safeEmbed = !uploadSrc && isSafeEmbedUrl(embedUrl) ? embedUrl! : null;

  useEffect(() => {
    if (!open) return;

    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);

    const t = window.setTimeout(() => closeRef.current?.focus(), 40);

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      window.clearTimeout(t);
      restoreFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl overflow-hidden rounded-xl bg-bg shadow-2xl ring-1 ring-border sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-sm font-semibold sm:text-base">
              {title}
            </h2>
            {channelName ? (
              <p className="mt-0.5 truncate text-xs text-muted">{channelName}</p>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close video"
            className="shrink-0 rounded-lg p-1.5 text-muted transition hover:bg-surface-2 hover:text-text"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className="aspect-video w-full bg-black">
          {uploadSrc ? (
            <video
              src={uploadSrc}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="h-full w-full"
            />
          ) : safeEmbed ? (
            <iframe
              title={title}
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

        <div className="space-y-1.5 border-t border-border px-3 py-2.5 text-xs text-muted sm:px-4">
          {channelName ? <p>Source channel: {channelName}</p> : null}
          {videoUrl && !uploadSrc ? (
            <a
              href={videoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline"
            >
              Watch on original platform
              <ExternalLink size={14} aria-hidden />
            </a>
          ) : null}
          {uploadSrc ? null : (
            <p>
              Chitrapata is an independent learning platform and does not claim endorsement by the
              video creator. Playback uses the official YouTube player.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
