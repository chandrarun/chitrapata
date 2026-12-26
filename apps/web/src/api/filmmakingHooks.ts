import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost, apiPostForm } from './client.ts';

// ── Public types ────────────────────────────────────────────────────────────

export type FilmmakingDepartmentSummary = {
  id: string;
  code: string;
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  descriptionEn?: string | null;
  descriptionKn?: string | null;
  icon?: string | null;
  displayOrder: number;
  approvedCount?: number;
};

export type FilmmakingTopic = {
  id: string;
  slug: string;
  nameEn: string;
  nameKn?: string | null;
  displayOrder: number;
};

export type FilmmakingDepartmentDetail = FilmmakingDepartmentSummary & {
  topics: FilmmakingTopic[];
};

export type FilmmakingVideoCard = {
  id: string;
  slug: string;
  title: string;
  thumbnailUrl: string | null;
  channelName: string | null;
  language: string;
  contentType: string;
  departments: { slug: string; nameEn: string }[];
  topics: { slug: string; nameEn: string }[];
};

export type FilmmakingVideoList = {
  items: FilmmakingVideoCard[];
  page: number;
  limit: number;
  total: number;
};

export type FilmmakingVideoDetail = {
  id: string;
  slug: string;
  title: string;
  titleEn?: string | null;
  titleKn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  descriptionKn?: string | null;
  platform: string;
  embedUrl: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  channelName: string | null;
  channelUrl?: string | null;
  language: string;
  contentType: string;
  durationSeconds?: number | null;
  publishedAt?: string | null;
  departments: {
    id: string;
    slug: string;
    nameEn: string;
    nameKn?: string | null;
    code: string;
  }[];
  topics: {
    id: string;
    slug: string;
    nameEn: string;
    nameKn?: string | null;
  }[];
};

function qs(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') sp.set(k, v);
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

// ── Public hooks ────────────────────────────────────────────────────────────

export function useFilmmakingDepartments(language?: string) {
  return useQuery({
    queryKey: ['filmmaking', 'departments', language ?? ''],
    queryFn: () =>
      apiGet<{ data: FilmmakingDepartmentSummary[] }>(
        `/filmmaking/departments${qs({ language })}`,
      ),
    staleTime: 60_000,
    retry: 0,
  });
}

export function useFilmmakingDepartment(slug?: string, language?: string) {
  return useQuery({
    queryKey: ['filmmaking', 'department', slug, language ?? ''],
    queryFn: () =>
      apiGet<{ data: FilmmakingDepartmentDetail }>(
        `/filmmaking/departments/${slug}${qs({ language })}`,
      ),
    enabled: Boolean(slug),
    staleTime: 60_000,
    retry: 0,
  });
}

export function useFilmmakingDepartmentVideos(
  slug?: string,
  params: Record<string, string | undefined> = {},
) {
  return useQuery({
    queryKey: ['filmmaking', 'department-videos', slug, params],
    queryFn: () =>
      apiGet<{ data: FilmmakingVideoList }>(
        `/filmmaking/departments/${slug}/videos${qs(params)}`,
      ),
    enabled: Boolean(slug),
    staleTime: 30_000,
    retry: 0,
  });
}

export function useFilmmakingVideos(params: Record<string, string | undefined> = {}) {
  return useQuery({
    queryKey: ['filmmaking', 'videos', params],
    queryFn: () => apiGet<{ data: FilmmakingVideoList }>(`/filmmaking/videos${qs(params)}`),
    staleTime: 30_000,
    retry: 0,
  });
}

export function useFilmmakingVideo(slug?: string) {
  return useQuery({
    queryKey: ['filmmaking', 'video', slug],
    queryFn: () => apiGet<{ data: FilmmakingVideoDetail }>(`/filmmaking/videos/${slug}`),
    enabled: Boolean(slug),
    staleTime: 30_000,
    retry: 0,
  });
}

// ── Admin hooks ─────────────────────────────────────────────────────────────

/** PENDING_REVIEW is shown to admins as "Draft"; APPROVED as "Published". */
export type FilmmakingAdminStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'ARCHIVED'
  | 'REJECTED'
  | 'UNAVAILABLE'
  | 'DISCOVERED';

export type FilmmakingAdminVideo = {
  id: string;
  slug: string;
  title: string;
  status: FilmmakingAdminStatus;
  platform: 'YOUTUBE' | 'VIMEO' | 'UPLOAD' | string;
  thumbnailUrl: string | null;
  channelName: string | null;
  channelUrl: string | null;
  videoUrl: string | null;
  embedUrl: string | null;
  description?: string | null;
  language: string;
  sortOrder: number;
  departments: { id: string; code: string; slug: string; nameEn: string }[];
  createdAt?: string | null;
};

export type FilmmakingAdminVideoList = {
  items: FilmmakingAdminVideo[];
  page: number;
  limit: number;
  total: number;
};

export type FilmmakingAdminDepartment = FilmmakingDepartmentSummary & {
  isActive: boolean;
  publishedCount: number;
  _count?: { topics: number; videos: number };
};

export type FilmmakingLinkPreview = {
  platform: string;
  externalVideoId: string;
  videoUrl: string;
  title: string | null;
  channelName: string | null;
  channelUrl: string | null;
  thumbnailUrl: string | null;
  available: boolean;
  existing: { id: string; title: string; status: string } | null;
};

export type FilmmakingVideoPatch = {
  title?: string;
  channelName?: string | null;
  channelUrl?: string | null;
  description?: string | null;
  departmentId?: string;
  language?: FilmmakingLanguage;
};

/** Languages admins can tag a tutorial with. */
export const FILMMAKING_LANGUAGES = [
  { value: 'ENGLISH', label: 'English' },
  { value: 'KANNADA', label: 'Kannada' },
  { value: 'TELUGU', label: 'Telugu' },
] as const;

export type FilmmakingLanguage = (typeof FILMMAKING_LANGUAGES)[number]['value'];

const ADMIN_KEY = ['admin', 'filmmaking'] as const;

function useInvalidateFilmmaking() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ADMIN_KEY });
    void qc.invalidateQueries({ queryKey: ['filmmaking'] });
  };
}

export function useAdminFilmmakingDepartments() {
  return useQuery({
    queryKey: [...ADMIN_KEY, 'departments'],
    queryFn: () => apiGet<{ data: FilmmakingAdminDepartment[] }>('/admin/filmmaking/departments'),
    staleTime: 15_000,
    retry: 0,
  });
}

export function useAdminFilmmakingVideos(params: Record<string, string | undefined>, enabled = true) {
  return useQuery({
    queryKey: [...ADMIN_KEY, 'videos', params],
    queryFn: () =>
      apiGet<{ data: FilmmakingAdminVideoList }>(`/admin/filmmaking/videos${qs(params)}`),
    enabled,
    staleTime: 10_000,
    retry: 0,
  });
}

export function useFilmmakingLinkPreview() {
  return useMutation({
    mutationFn: (url: string) =>
      apiGet<{ data: FilmmakingLinkPreview }>(
        `/admin/filmmaking/link-preview${qs({ url })}`,
      ),
  });
}

export function useAddFilmmakingLink() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: (body: {
      url: string;
      departmentId: string;
      title: string;
      channelName?: string;
      description?: string;
      language: FilmmakingLanguage;
      publish: boolean;
    }) => apiPost<{ data: FilmmakingAdminVideo }>('/admin/filmmaking/videos/submit', body),
    onSuccess: invalidate,
  });
}

export function useUploadFilmmakingVideo() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: (form: FormData) =>
      apiPostForm<{ data: FilmmakingAdminVideo }>('/admin/filmmaking/videos/upload', form),
    onSuccess: invalidate,
  });
}

export function usePatchFilmmakingVideo() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: ({ id, ...body }: FilmmakingVideoPatch & { id: string }) =>
      apiPatch<{ data: FilmmakingAdminVideo }>(`/admin/filmmaking/videos/${id}`, body),
    onSuccess: invalidate,
  });
}

export type FilmmakingStatusAction = 'approve' | 'unpublish' | 'archive';

export function useSetFilmmakingVideoStatus() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: FilmmakingStatusAction }) =>
      apiPost<{ data: FilmmakingAdminVideo }>(`/admin/filmmaking/videos/${id}/${action}`),
    onSuccess: invalidate,
  });
}

export function useDeleteFilmmakingVideo() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: (id: string) => apiDelete<{ data: unknown }>(`/admin/filmmaking/videos/${id}`),
    onSuccess: invalidate,
  });
}

export function useReorderFilmmakingVideos() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: (body: { departmentId: string; videoIds: string[] }) =>
      apiPost<{ data: unknown }>('/admin/filmmaking/videos/reorder', body),
    onSuccess: invalidate,
  });
}

export function useCreateFilmmakingDepartment() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: (body: { nameEn: string; descriptionEn?: string }) =>
      apiPost<{ data: FilmmakingAdminDepartment }>('/admin/filmmaking/departments', body),
    onSuccess: invalidate,
  });
}

export function usePatchFilmmakingDepartment() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      nameEn?: string;
      descriptionEn?: string | null;
      isActive?: boolean;
    }) => apiPatch<{ data: FilmmakingAdminDepartment }>(`/admin/filmmaking/departments/${id}`, body),
    onSuccess: invalidate,
  });
}

export function useDeleteFilmmakingDepartment() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: (id: string) =>
      apiDelete<{ data: unknown }>(`/admin/filmmaking/departments/${id}`),
    onSuccess: invalidate,
  });
}

export function useReorderFilmmakingDepartments() {
  const invalidate = useInvalidateFilmmaking();
  return useMutation({
    mutationFn: (ids: string[]) =>
      apiPost<{ data: unknown }>('/admin/filmmaking/departments/reorder', { ids }),
    onSuccess: invalidate,
  });
}
