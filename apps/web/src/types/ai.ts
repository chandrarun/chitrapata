/**
 * Types for the editorial AI pipeline: the crawlers that watch Kannada cinema
 * sources, the update proposals they produce, and the review trail behind them.
 */

export type EntityKind = 'movie' | 'person' | 'news' | 'event' | 'gallery';

export type SourceKind = 'rss' | 'api' | 'social' | 'scraper' | 'newsletter';

export type SourceTier = 'primary' | 'secondary' | 'community';

export type SourceStatus = 'healthy' | 'degraded' | 'down' | 'paused';

export interface Source {
  id: string;
  name: string;
  kannadaName?: string;
  url: string;
  kind: SourceKind;
  tier: SourceTier;
  status: SourceStatus;
  /** Editorial trust, 0–100. Drives auto-apply thresholds. */
  trustScore: number;
  fetchIntervalMinutes: number;
  lastCheckedAt: string;
  lastSuccessAt?: string;
  itemsLast24h: number;
  /** Share of failed fetches in the last 24 hours, 0–1. */
  errorRate: number;
  latencyMs: number;
  language: 'kn' | 'en' | 'mixed';
  note?: string;
}

export interface Evidence {
  id: string;
  sourceId: string;
  url: string;
  title: string;
  excerpt: string;
  capturedAt: string;
  /** Extraction confidence for this single citation, 0–1. */
  confidence: number;
}

export type AIUpdateKind =
  | 'new-movie'
  | 'movie-status'
  | 'release-date'
  | 'cast'
  | 'crew'
  | 'person'
  | 'news'
  | 'event'
  | 'gallery';

export type AIUpdateStatus = 'pending' | 'approved' | 'rejected' | 'auto-applied';

export interface AIUpdateField {
  field: string;
  label: string;
  /** `null` when the proposal adds a value that does not exist yet. */
  currentValue: string | null;
  proposedValue: string;
}

export interface AIUpdate {
  id: string;
  kind: AIUpdateKind;
  status: AIUpdateStatus;
  entityKind: EntityKind;
  /** Missing for brand new entities the agent wants to create. */
  entityId?: string;
  entitySlug?: string;
  entityLabel: string;
  summary: string;
  kannadaSummary: string;
  fields: AIUpdateField[];
  /** Aggregate confidence across all evidence, 0–1. */
  confidence: number;
  evidence: Evidence[];
  agent: string;
  detectedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
}

export type ConflictStatus = 'open' | 'resolved' | 'escalated';

export interface ConflictClaim {
  id: string;
  sourceId: string;
  value: string;
  confidence: number;
  publishedAt: string;
  url: string;
}

export interface AIConflict {
  id: string;
  status: ConflictStatus;
  entityKind: EntityKind;
  entityId?: string;
  entitySlug?: string;
  entityLabel: string;
  field: string;
  fieldLabel: string;
  detectedAt: string;
  claims: ConflictClaim[];
  /** Winning value once an editor picks a side. */
  resolvedValue?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export type AuditAction =
  | 'approved'
  | 'rejected'
  | 'auto-applied'
  | 'edited'
  | 'reverted'
  | 'source-paused'
  | 'conflict-resolved';

export interface AuditLog {
  id: string;
  at: string;
  actor: string;
  action: AuditAction;
  targetKind: 'ai-update' | 'conflict' | 'source';
  targetId: string;
  targetLabel: string;
  note?: string;
}

export interface EntityAlias {
  id: string;
  entityKind: EntityKind;
  entityId: string;
  alias: string;
  language: 'kn' | 'en' | 'translit';
  sourceId?: string;
}

export interface AgentMetrics {
  proposalsLast24h: number;
  pending: number;
  approved: number;
  rejected: number;
  autoApplied: number;
  openConflicts: number;
  /** Mean confidence across every proposal, 0–1. */
  averageConfidence: number;
  /** Approved / (approved + rejected), 0–1. */
  approvalRate: number;
  sourcesHealthy: number;
  sourcesTotal: number;
  lastRunAt: string;
}
