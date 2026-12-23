import { Images } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import type { GalleryImage } from '../../types/index.ts';
import { EmptyState } from '../common/EmptyState.tsx';
import { Skeleton } from '../common/Skeleton.tsx';
import { GalleryCard } from './GalleryCard.tsx';

export interface GalleryMasonryProps {
  images: GalleryImage[];
  loading?: boolean;
  skeletonCount?: number;
  onSelect?: (index: number) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

const SKELETON_HEIGHTS = ['h-52', 'h-72', 'h-60', 'h-80', 'h-56', 'h-68'];

export function GalleryMasonry({
  images,
  loading = false,
  skeletonCount = 9,
  onSelect,
  emptyTitle = 'ಚಿತ್ರಗಳು ಸಿಗಲಿಲ್ಲ',
  emptyDescription = 'ಬೇರೆ ಫಿಲ್ಟರ್ ಆಯ್ಕೆ ಮಾಡಿ ಪ್ರಯತ್ನಿಸಿ.',
  className,
}: GalleryMasonryProps) {
  if (loading) {
    return (
      <div className={cn('columns-2 gap-4 sm:columns-3 lg:columns-4', className)}>
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <Skeleton
            key={index}
            className={cn('mb-4 w-full break-inside-avoid', SKELETON_HEIGHTS[index % SKELETON_HEIGHTS.length])}
          />
        ))}
      </div>
    );
  }

  if (images.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        icon={<Images size={22} aria-hidden="true" />}
      />
    );
  }

  return (
    <div className={cn('columns-2 gap-4 sm:columns-3 lg:columns-4', className)}>
      {images.map((image, index) => (
        <GalleryCard
          key={image.id}
          image={image}
          eager={index < 4}
          onOpen={onSelect ? () => onSelect(index) : undefined}
          className="mb-4 break-inside-avoid"
        />
      ))}
    </div>
  );
}
