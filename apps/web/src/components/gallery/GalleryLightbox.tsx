import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, Heart, Share2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/cn.ts';
import { useFavorites } from '../../hooks/useFavorites.ts';
import { getEventTypeLabel, getPhotographyTypeLabel } from '../../lib/labels.ts';
import type { GalleryImage, Movie } from '../../types/index.ts';

export interface GalleryLightboxProps {
  images: GalleryImage[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
  movies?: ReadonlyMap<string, Movie>;
}

export function GalleryLightbox({
  images,
  index,
  onClose,
  onIndexChange,
  movies,
}: GalleryLightboxProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [shared, setShared] = useState(false);
  const { isFavorite, toggleFavorite } = useFavorites();

  const open = index !== null && index >= 0 && index < images.length;
  const image = open ? images[index] : undefined;

  const goTo = useCallback(
    (next: number) => {
      if (images.length === 0) {
        return;
      }
      onIndexChange((next + images.length) % images.length);
    },
    [images.length, onIndexChange],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goTo((index ?? 0) + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goTo((index ?? 0) - 1);
      }
    };

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
    };
  }, [open, index, goTo, onClose]);

  useEffect(() => {
    setShared(false);
  }, [index]);

  if (!open || !image) {
    return null;
  }

  const movie = image.movieId ? movies?.get(image.movieId) : undefined;
  const favorite = isFavorite('gallery', image.id);

  const share = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#${image.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: image.caption, text: image.alt, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setShared(true);
    } catch {
      // The user dismissed the share sheet or the clipboard is unavailable.
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.caption}
      className="fixed inset-0 z-60 flex flex-col bg-black/95"
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <p className="font-sans text-xs text-white/50">
          {index + 1} / {images.length}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              toggleFavorite('gallery', image.id);
            }}
            aria-pressed={favorite}
            aria-label={favorite ? 'ಇಷ್ಟಪಟ್ಟ ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯಿರಿ' : 'ಇಷ್ಟಪಟ್ಟ ಪಟ್ಟಿಗೆ ಸೇರಿಸಿ'}
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-full border border-white/15 transition-colors',
              favorite ? 'text-accent' : 'text-white/70 hover:text-white',
            )}
          >
            <Heart size={17} aria-hidden="true" fill={favorite ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => {
              void share();
            }}
            aria-label="ಹಂಚಿಕೊಳ್ಳಿ"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/70 transition-colors hover:text-white"
          >
            {shared ? (
              <Check size={17} aria-hidden="true" className="text-accent" />
            ) : (
              <Share2 size={17} aria-hidden="true" />
            )}
          </button>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="ಮುಚ್ಚಿ"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/70 transition-colors hover:text-white"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-16">
        <button
          type="button"
          onClick={() => goTo(index - 1)}
          aria-label="ಹಿಂದಿನ ಚಿತ್ರ"
          className="absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white/75 backdrop-blur-sm transition-colors hover:text-white sm:left-4"
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </button>

        <img
          src={image.src}
          alt={image.alt}
          className="max-h-full max-w-full rounded-lg object-contain"
        />

        <button
          type="button"
          onClick={() => goTo(index + 1)}
          aria-label="ಮುಂದಿನ ಚಿತ್ರ"
          className="absolute right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white/75 backdrop-blur-sm transition-colors hover:text-white sm:right-4"
        >
          <ChevronRight size={22} aria-hidden="true" />
        </button>
      </div>

      <div className="safe-pb border-t border-white/10 px-4 py-5 sm:px-6">
        <p className="font-kannada text-sm leading-relaxed text-white sm:text-base">
          {image.caption}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/55">
          {movie ? (
            <Link
              to={`/movies/${movie.slug}`}
              onClick={onClose}
              className="font-kannada text-accent transition-opacity hover:opacity-80"
            >
              {movie.kannadaTitle ?? movie.title}
            </Link>
          ) : null}
          {image.photographyType ? (
            <span className="font-kannada">
              {getPhotographyTypeLabel(image.photographyType)}
            </span>
          ) : null}
          {image.eventType ? (
            <span className="font-kannada">{getEventTypeLabel(image.eventType)}</span>
          ) : null}
          {image.photographer ? (
            <span className="inline-flex items-center gap-1.5">
              <Camera size={12} aria-hidden="true" />
              {image.photographer}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
