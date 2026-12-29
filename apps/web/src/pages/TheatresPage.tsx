import { useQuery } from '@tanstack/react-query';
import { Seo } from '../components/common/Seo.tsx';
import { Skeleton } from '../components/common/Skeleton.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { TheatreList, type Theatre } from '../components/theatres/TheatreList.tsx';
import { apiGet } from '../api/client.ts';
import { container } from '../lib/layout.ts';

export default function TheatresPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['theatres', 'list'],
    queryFn: () => apiGet<{ data: Theatre[] }>('/theatres'),
    staleTime: 60_000,
    retry: 0,
  });

  return (
    <>
      <Seo title="Theatres in Karnataka | ಚಿತ್ರಪಟ" path="/theatres" />
      <div className={`${container} py-10`}>
        <h1 className="text-3xl font-semibold sm:text-4xl">Theatres in Karnataka</h1>
        <p className="mt-2 mb-8 text-muted">Find cinema theatres and their locations across the state.</p>
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : isError ? (
          <EmptyState title="Could not load theatres" actionLabel="Try again" onAction={() => void refetch()} />
        ) : (
          <TheatreList theatres={data?.data ?? []} />
        )}
      </div>
    </>
  );
}
