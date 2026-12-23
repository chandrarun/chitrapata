/**
 * Client mirror of `@chitrapata/intelligence` managed agent IDs / labels.
 * Prefer live names from GET /admin/agents; these are fallbacks for loading/error.
 */

export const AGENT_IDS = {
  CINEMA_MONTHLY: 'cinema-intelligence-monthly',
  CINEMA_DAILY: 'cinema-intelligence-daily',
  NEWS: 'news-agent',
  FULL_MOVIE: 'full-movie-agent',
  FILMMAKING: 'filmmaking-agent',
  SOCIAL_HEALTH: 'social-health',
  SOCIAL_DISCOVERY: 'social-discovery',
  YOUTUBE_SCRAPER: 'youtube-url-scraper',
} as const;

export type ManagedAgentId = (typeof AGENT_IDS)[keyof typeof AGENT_IDS];

/** Canonical display names — keep in sync with packages/intelligence agentRegistry. */
export const AGENT_LABELS: Record<ManagedAgentId, string> = {
  [AGENT_IDS.CINEMA_MONTHLY]: 'Cinema Intelligence (Monthly)',
  [AGENT_IDS.CINEMA_DAILY]: 'Cinema Intelligence (Daily)',
  [AGENT_IDS.NEWS]: 'News Agent',
  [AGENT_IDS.FULL_MOVIE]: 'Full Movie Agent',
  [AGENT_IDS.FILMMAKING]: 'Filmmaking Learning Hub Agent',
  [AGENT_IDS.SOCIAL_HEALTH]: 'Social Account Health',
  [AGENT_IDS.SOCIAL_DISCOVERY]: 'Social Discovery & Reverify',
  [AGENT_IDS.YOUTUBE_SCRAPER]: 'YouTube URL Scraper',
};

/** Where each agent is run from in the admin UI. */
export const AGENT_RUN_PATH: Record<ManagedAgentId, string> = {
  [AGENT_IDS.CINEMA_MONTHLY]: '/admin/intelligence#agent-cinema-intelligence-monthly',
  [AGENT_IDS.CINEMA_DAILY]: '/admin/intelligence#agent-cinema-intelligence-daily',
  [AGENT_IDS.NEWS]: '/admin/intelligence#agent-news-agent',
  [AGENT_IDS.FULL_MOVIE]: '/admin/intelligence#agent-full-movie-agent',
  [AGENT_IDS.FILMMAKING]: '/admin/filmmaking/agent',
  [AGENT_IDS.SOCIAL_HEALTH]: '/admin/social',
  [AGENT_IDS.SOCIAL_DISCOVERY]: '/admin/social',
  [AGENT_IDS.YOUTUBE_SCRAPER]: '/admin/intelligence#agent-youtube-url-scraper',
};

export function agentDomId(agentId: string): string {
  return `agent-${agentId}`;
}

export function agentLabel(agentId: string, liveName?: string | null): string {
  if (liveName?.trim()) return liveName.trim();
  return AGENT_LABELS[agentId as ManagedAgentId] ?? agentId;
}
