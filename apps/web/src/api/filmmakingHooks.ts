import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPatch, apiPost } from './client.ts';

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

// ── Admin types ─────────────────────────────────────────────────────────────

export type FilmmakingDashboard = {
  discovered: number;
  educational: number;
  approved: number;
  pendingReview: number;
  rejected: number;
  duplicates: number;
  unavailable: number;
  trustedSources: number;
  byDepartment: { code: string; nameEn: string; approved: number }[];
};

export type FilmmakingAgentStatus = {
  running: boolean;
  activeRunId: string | null;
  stopRequested?: boolean;
  status?: 'idle' | 'running' | 'completed' | 'failed' | 'stopped';
  action?: string | null;
  phase?: string;
  index?: number;
  total?: number;
  currentLabel?: string | null;
  counters?: {
    queryCount: number;
    discoveredCount: number;
    educationalCount: number;
    duplicateCount: number;
    reviewCount: number;
    approvedCount: number;
    rejectedCount: number;
  };
  recentOutcomes?: { title: string; outcome: string; reason?: string }[];
  error?: string | null;
  lastRun: {
    id: string;
    action?: string | null;
    status: string;
    startedAt: string;
    finishedAt?: string | null;
    discoveredCount?: number | null;
    pendingCount?: number | null;
    approvedCount?: number | null;
    rejectedCount?: number | null;
    duplicateCount?: number | null;
    unavailableCount?: number | null;
    errorMessage?: string | null;
  } | null;
};

export type FilmmakingAgentAction =
  | 'discovery'
  | 'classification'
  | 'availability'
  | 'revalidate';

export type FilmmakingAdminVideo = {
  id: string;
  slug: string;
  title: string;
  status: string;
  thumbnailUrl: string | null;
  channelName: string | null;
  language: string;
  contentType: string;
  videoUrl: string | null;
  embedUrl: string | null;
  platform: string;
  description?: string | null;
  qualityScore: number | null;
  relevanceScore: number | null;
  languageConfidence?: number | null;
  classificationReason?: string | null;
  rejectionReason?: string | null;
  reviewNote?: string | null;
  isEducational?: boolean;
  departments: { id: string; code: string; slug: string; nameEn: string; nameKn?: string | null }[];
  topics: { id: string; slug: string; nameEn: string; nameKn?: string | null; departmentId?: string }[];
  evidence?: {
    id: string;
    evidenceType?: string | null;
    kind?: string | null;
    sourceUrl?: string | null;
    evidenceText?: string | null;
    confidenceScore?: number | null;
    retrievedAt?: string | null;
  }[];
  source?: { id: string; name: string } | null;
  discoveredAt?: string | null;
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
  _count?: { topics: number; videos: number };
};

export type FilmmakingAdminTopic = FilmmakingTopic & {
  departmentId: string;
  descriptionEn?: string | null;
  descriptionKn?: string | null;
  isActive: boolean;
  department?: { id: string; code: string; slug: string; nameEn: string };
};

export type FilmmakingAdminSource = {
  id: string;
  name: string;
  websiteUrl: string;
  sourceType: string;
  authorityLevel: number;
  official: boolean;
  active: boolean;
  youtubeChannelId?: string | null;
  reliabilityScore?: number | null;
  languageSupport?: string[];
  departments?: string[];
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

export function useFilmmakingDepartments() {
  return useQuery({
    queryKey: ['filmmaking', 'departments'],
    queryFn: () => apiGet<{ data: FilmmakingDepartmentSummary[] }>('/filmmaking/departments'),
    staleTime: 60_000,
    retry: 0,
  });
}

export function useFilmmakingDepartment(slug?: string) {
  return useQuery({
    queryKey: ['filmmaking', 'department', slug],
    queryFn: () => apiGet<{ data: FilmmakingDepartmentDetail }>(`/filmmaking/departments/${slug}`),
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

export function useFilmmakingDashboard() {
  return useQuery({
    queryKey: ['admin', 'filmmaking', 'dashboard'],
    queryFn: () => apiGet<{ data: FilmmakingDashboard }>('/admin/filmmaking/dashboard'),
    staleTime: 15_000,
    retry: 0,
  });
}

export function useFilmmakingAgentStatus(opts?: { pollWhenRunning?: boolean }) {
  const poll = opts?.pollWhenRunning !== false;
  return useQuery({
    queryKey: ['admin', 'filmmaking', 'agent-status'],
    queryFn: () => apiGet<{ data: FilmmakingAgentStatus }>('/admin/filmmaking/agent/status'),
    staleTime: 5_000,
    retry: 0,
    refetchInterval: (query) => {
      if (!poll) return false;
      return query.state.data?.data?.running ? 2_000 : false;
    },
  });
}

export function useRunFilmmakingAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      action: FilmmakingAgentAction;
      language?: string;
      departmentCodes?: string[];
      trustedSourcesOnly?: boolean;
      publishedAfter?: string;
      limit?: number;
    }) => apiPost<{ data: { runId: string; status: string } }>('/admin/filmmaking/agent/run', body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking', 'agent-status'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking', 'dashboard'] });
    },
  });
}

export function useStopFilmmakingAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<{ data: unknown }>('/admin/filmmaking/agent/stop'),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking', 'agent-status'] });
    },
  });
}

export function useSubmitFilmmakingUrl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      url: string;
      title?: string;
      learningNotes?: string;
      departmentCodes?: string[];
      topicSlugs?: string[];
    }) => apiPost<{ data: FilmmakingAdminVideo }>('/admin/filmmaking/videos/submit', body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking'] });
    },
  });
}

export function useAdminFilmmakingVideos(params: Record<string, string | undefined> = {}) {
  return useQuery({
    queryKey: ['admin', 'filmmaking', 'videos', params],
    queryFn: () =>
      apiGet<{ data: FilmmakingAdminVideoList }>(`/admin/filmmaking/videos${qs(params)}`),
    staleTime: 10_000,
    retry: 0,
  });
}

export function useApproveFilmmakingVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      apiPost<{ data: FilmmakingAdminVideo }>(`/admin/filmmaking/videos/${id}/approve`, { note }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking'] });
    },
  });
}

export function useRejectFilmmakingVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      apiPost<{ data: FilmmakingAdminVideo }>(`/admin/filmmaking/videos/${id}/reject`, { reason }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking'] });
    },
  });
}

export function useArchiveFilmmakingVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      apiPost<{ data: FilmmakingAdminVideo }>(`/admin/filmmaking/videos/${id}/archive`, { note }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking'] });
    },
  });
}

export function usePatchFilmmakingVideo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      title?: string;
      description?: string | null;
      channelName?: string | null;
      contentType?: string;
      language?: string;
      departmentCodes?: string[];
      classificationReason?: string | null;
    }) => apiPatch<{ data: FilmmakingAdminVideo }>(`/admin/filmmaking/videos/${id}`, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking'] });
    },
  });
}

export function useAdminFilmmakingDepartments() {
  return useQuery({
    queryKey: ['admin', 'filmmaking', 'departments'],
    queryFn: () => apiGet<{ data: FilmmakingAdminDepartment[] }>('/admin/filmmaking/departments'),
    staleTime: 30_000,
    retry: 0,
  });
}

export function usePatchFilmmakingDepartment() {
  const qc = useQueryClient();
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
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'filmmaking', 'departments'] });
      void qc.invalidateQueries({ queryKey: ['filmmaking', 'departments'] });
    },
  });
}

export function useAdminFilmmakingTopics(departmentId?: string) {
  return useQuery({
    queryKey: ['admin', 'filmmaking', 'topics', departmentId ?? 'all'],
    queryFn: () =>
      apiGet<{ data: FilmmakingAdminTopic[] }>(
        `/admin/filmmaking/topics${qs({ departmentId })}`,
      ),
    staleTime: 30_000,
    retry: 0,
  });
}

export function useAdminFilmmakingSources() {
  return useQuery({
    queryKey: ['admin', 'filmmaking', 'sources'],
    queryFn: () => apiGet<{ data: FilmmakingAdminSource[] }>('/admin/filmmaking/sources'),
    staleTime: 30_000,
    retry: 0,
  });
}
