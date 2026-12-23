import { Play } from 'lucide-react';
import { cn } from '../../lib/cn.ts';

export interface VideoLibraryCardProps {
  title: string;
  thumbnailUrl?: string | null;
  channelName?: string | null;
  departmentName?: string | null;
  language?: string | null;
  onOpen: () => void;
  className?: string;
}

function formatLanguage(lang?: string | null): string {
  if (!lang) return '';
  return lang
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

export function VideoLibraryCard({
  title,
  thumbnailUrl,
  channelName,
  departmentName,
  language,
  onOpen,
  className,
}: VideoLibraryCardProps) {
  const meta = [channelName, departmentName, formatLanguage(language)].filter(Boolean).join(' · ');

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'group w-full text-left transition',
        className,
      )}
    >
      <div className="relative aspect-video overflow-hidden rounded-xl bg-surface-2 ring-1 ring-border transition group-hover:ring-accent/50">
        {thumbnailUrl ? (
          <img
            src={thumbnailUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted">No thumbnail</div>
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/35">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-[#14241c] opacity-0 shadow-lg transition group-hover:opacity-100">
            <Play size={18} fill="currentColor" aria-hidden />
          </span>
        </span>
      </div>
      <p className="mt-2.5 line-clamp-2 text-sm font-semibold leading-snug text-text group-hover:text-accent">
        {title}
      </p>
      {meta ? <p className="mt-1 line-clamp-1 text-xs text-muted">{meta}</p> : null}
    </button>
  );
}
