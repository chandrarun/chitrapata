import {
  DatabaseConsistencyAgent,
  DuplicateDetectionAgent,
  GalleryDiscoveryAgent,
  MovieIntelligenceAgent,
  NewsDiscoveryAgent,
  PeopleIntelligenceAgent,
  ProductionTrackerAgent,
  ReleaseCalendarAgent,
  SourceHealthAgent,
  TestimonialAgent,
} from '../agents/index.ts';
import type { AgentResult, CinemaAgent } from '../agents/types.ts';
import { getJob, isJobName, JOB_NAMES, type JobName } from '../jobs/registry.ts';
import { MockAIProvider } from '../providers/mock.ts';
import type { AIProvider } from '../providers/types.ts';

export interface CinemaJobRunResult {
  job: JobName;
  definition: ReturnType<typeof getJob>;
  result: AgentResult;
}

export interface ChitrapataCinemaAgentOptions {
  provider?: AIProvider;
}

export class ChitrapataCinemaAgent {
  private readonly provider: AIProvider;
  private readonly agents: Record<string, CinemaAgent>;

  constructor(options: ChitrapataCinemaAgentOptions = {}) {
    this.provider = options.provider ?? new MockAIProvider();
    this.agents = {
      NewsDiscoveryAgent: new NewsDiscoveryAgent(this.provider),
      MovieIntelligenceAgent: new MovieIntelligenceAgent(this.provider),
      PeopleIntelligenceAgent: new PeopleIntelligenceAgent(this.provider),
      ProductionTrackerAgent: new ProductionTrackerAgent(this.provider),
      ReleaseCalendarAgent: new ReleaseCalendarAgent(this.provider),
      TestimonialAgent: new TestimonialAgent(this.provider),
      GalleryDiscoveryAgent: new GalleryDiscoveryAgent(this.provider),
      DuplicateDetectionAgent: new DuplicateDetectionAgent(this.provider),
      SourceHealthAgent: new SourceHealthAgent(this.provider),
      DatabaseConsistencyAgent: new DatabaseConsistencyAgent(this.provider),
    };
  }

  getProvider(): AIProvider {
    return this.provider;
  }

  async run(job: string, input?: string): Promise<CinemaJobRunResult> {
    if (!isJobName(job)) {
      throw new Error(`Unknown job "${job}". Valid jobs: ${JOB_NAMES.join(', ')}`);
    }

    const definition = getJob(job);
    if (!definition.enabled) {
      throw new Error(`Job "${job}" is disabled in the registry.`);
    }

    const agent = this.agents[definition.agent];
    if (!agent) {
      throw new Error(`No agent registered for job "${job}" (${definition.agent}).`);
    }

    const context = {
      jobId: `${job}-${Date.now()}`,
      jobName: job,
      runAt: new Date().toISOString(),
      inputSummary: input?.slice(0, 120),
    };

    const result = await agent.run(context, input);
    return { job, definition, result };
  }
}

/** Shared singleton using MockAIProvider — safe for local admin demos. */
export const cinemaAgent = new ChitrapataCinemaAgent();
