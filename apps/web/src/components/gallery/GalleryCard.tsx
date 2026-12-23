import { Camera, Maximize2 } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import { getPhotographyTypeLabel } from '../../lib/labels.ts';
import type { GalleryImage } from '../../types/index.ts';

export interface GalleryCardProps {
  image: GalleryImage;
  onOpen?: () => void;
  eager?: boolean;
  className?: string;
}

export function GalleryCard({ image, onOpen, eager = false, className }: GalleryCardProps) {
  const aspect =
    image.width && image.height ? `${image.width} / ${image.height}` : '4 / 3';

  return (
    <figure className={cn('group relative', className)}>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${image.alt} — ದೊಡ್ಡದಾಗಿ ನೋಡಿ`}
        className="block w-full overflow-hidden rounded-xl border border-border/60 bg-surface-2 text-left"
      >
        <img
          src={image.src}
          alt={image.alt}
          loading={eager ? 'eager' : 'lazy'}
          style={{ aspectRatio: aspect }}
          className="w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white/85 opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100"
        >
          <Maximize2 size={14} />
        </span>
        <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-1 p-4 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <span className="line-clamp-2 font-kannada text-[13px] leading-snug text-white">
            {image.caption}
          </span>
          <span className="mt-1.5 flex items-center gap-2 text-[11px] text-white/60">
            {image.photographyType ? (
              <span className="font-kannada">
                {getPhotographyTypeLabel(image.photographyType)}
              </span>
            ) : null}
            {image.photographer ? (
              <span className="inline-flex items-center gap-1">
                <Camera size={10} />
                {image.photographer}
              </span>
            ) : null}
          </span>
        </figcaption>
      </button>
    </figure>
  );
}
