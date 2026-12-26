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
    name: 'Agentic (Monthly)',
    description:
      'Optional deep sweep once a month across TMDB, Times of India and Google News for films the daily run missed. Overlaps with Agentic (Daily) — keep off unless the catalogue has gaps.',
    category: 'cinema-intelligence',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.CINEMA_DAILY,
    name: 'Agentic (Daily)',
    description:
      'The main movie agent. Every day it adds new and upcoming Kannada films from TMDB (poster, synopsis, cast & crew), finds their YouTube trailers, and checks release dates. New films and trailers wait for your approval.',
    category: 'cinema-intelligence',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.NEWS,
    name: 'News Agent',
    description:
      'Collects Kannada cinema news from RSS feeds for the News section and links articles to movies and people.',
    category: 'news',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.FULL_MOVIE,
    name: 'Full Movie Finder',
    description:
      'Searches YouTube for full-length films uploaded by rights holders; finds wait for approval. Uses the same YouTube quota as trailer search.',
    category: 'cinema-intelligence',
    triggerType: 'manual',
  },
  {
    agentId: AGENT_IDS.FILMMAKING,
    name: 'Filmmaking Tutorials',
    description:
      'Classifies filmmaking tutorial videos you add to the Learning Hub and checks they are still on YouTube.',
    category: 'filmmaking',
    triggerType: 'manual',
  },
  {
    agentId: AGENT_IDS.SOCIAL_HEALTH,
    name: 'Social Links Health Check',
    description: "Daily check that people's saved social media links still work.",
    category: 'social',
    triggerType: 'scheduled',
  },
  {
    agentId: AGENT_IDS.SOCIAL_DISCOVERY,
    name: 'Social Links Finder',
    description: "Finds and re-verifies people's official social media accounts when you run it.",
    category: 'social',
    triggerType: 'manual',
  },
  {
    agentId: AGENT_IDS.YOUTUBE_SCRAPER,
    name: 'YouTube Scraper (local only)',
    description:
      'Browser-based full-movie link scraper. Needs Python and Chrome on your own machine; it cannot run on the hosted server.',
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
