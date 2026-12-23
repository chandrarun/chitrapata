/**
 * Stable registry of production agents managed via admin enable/disable.
 * Metadata is code-owned; AgentConfiguration rows store only the enabled flag.
 */

export type AgentCategory =
  | 'cinema-intelligence'
  | 'news'
  | 'filmmaking'
  | 'social'
  | 'scraper';

export type AgentTriggerType = 'scheduled' | 'manual' | 'event' | 'mixed';

export type ManagedAgentDefinition = {
  agentId: string;
  name: string;
  description: string;
  category: AgentCategory;
  /** Primary trigger; agents may also be invoked manually via admin API. */
  triggerType: AgentTriggerType;
};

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

export const MANAGED_AGENTS: readonly ManagedAgentDefinition[] = [
  {
    agentId: AGENT_IDS.CINEMA_MONTHLY,
    name: 'Cinema Intelligence (Monthly)',
    description:
      'Monthly film discovery, entity resolution, confidence scoring, and catalogue proposals.',
    category: 'cinema-intelligence',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.CINEMA_DAILY,
    name: 'Cinema Intelligence (Daily)',
    description:
      'Daily IST phases: release discovery/verification, theatre verification, and reconciliation.',
    category: 'cinema-intelligence',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.NEWS,
    name: 'News Agent',
    description:
      'RSS news collection, classification, article persistence, and catalogue enrichment.',
    category: 'news',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.FULL_MOVIE,
    name: 'Full Movie Agent',
    description:
      'Searches YouTube for full-length film matches and writes PENDING FULL_MOVIE videos.',
    category: 'cinema-intelligence',
    triggerType: 'manual',
  },
  {
    agentId: AGENT_IDS.FILMMAKING,
    name: 'Filmmaking Learning Hub Agent',
    description:
      'Educational YouTube discovery, classification, availability checks, and revalidation.',
    category: 'filmmaking',
    triggerType: 'manual',
  },
  {
    agentId: AGENT_IDS.SOCIAL_HEALTH,
    name: 'Social Account Health',
    description: 'Periodic health checks for verified and likely-official person social accounts.',
    category: 'social',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.SOCIAL_DISCOVERY,
    name: 'Social Discovery & Reverify',
    description: 'Manual discovery and reverification of person social accounts.',
    category: 'social',
    triggerType: 'manual',
  },
  {
    agentId: AGENT_IDS.YOUTUBE_SCRAPER,
    name: 'YouTube URL Scraper',
    description: 'Browser-based scraper for full-movie YouTube URLs (Python child process).',
    category: 'scraper',
    triggerType: 'manual',
  },
] as const;

const byId = new Map(MANAGED_AGENTS.map((a) => [a.agentId, a]));

export function getManagedAgent(agentId: string): ManagedAgentDefinition | undefined {
  return byId.get(agentId);
}

export function isManagedAgentId(agentId: string): agentId is ManagedAgentId {
  return byId.has(agentId);
}

export function listManagedAgents(): ManagedAgentDefinition[] {
  return [...MANAGED_AGENTS];
}
