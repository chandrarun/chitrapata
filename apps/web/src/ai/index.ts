// Orchestrator
export {
  ChitrapataCinemaAgent,
  cinemaAgent,
  type CinemaJobRunResult,
  type ChitrapataCinemaAgentOptions,
} from './core/ChitrapataCinemaAgent.ts';

// Providers
export type { AIProvider, AIProviderOptions } from './providers/index.ts';
export { MockAIProvider, OpenAIProvider } from './providers/index.ts';

// Agents
export {
  NewsDiscoveryAgent,
  MovieIntelligenceAgent,
  PeopleIntelligenceAgent,
  ProductionTrackerAgent,
  ReleaseCalendarAgent,
  TestimonialAgent,
  GalleryDiscoveryAgent,
  DuplicateDetectionAgent,
  SourceHealthAgent,
  DatabaseConsistencyAgent,
  AgentExecutionError,
  type AgentContext,
  type AgentResult,
  type CinemaAgent,
} from './agents/index.ts';

// Jobs
export {
  JOB_NAMES,
  JOB_REGISTRY,
  getJob,
  isJobName,
  listJobs,
  type JobDefinition,
  type JobName,
  type JobSchedule,
} from './jobs/index.ts';

// Schemas
export * from './schemas/index.ts';

// Core utilities
export {
  classifyConfidence,
  getConfidenceThresholds,
  setConfidenceThresholds,
  resetConfidenceThresholds,
  meetsMinimumConfidence,
  DEFAULT_CONFIDENCE_THRESHOLDS,
  type ConfidenceBand,
  type ConfidenceThresholds,
} from './core/confidence.ts';
export {
  evidenceSchema,
  demoProposalMetaSchema,
  createDemoEvidence,
  createDemoProposalMeta,
  type Evidence,
  type DemoProposalMeta,
} from './core/evidence.ts';
export {
  detectLanguage,
  isMostlyKannada,
  normalizeMixedText,
  type ContentLanguage,
} from './core/language.ts';
export {
  matchEntity,
  resolveEntityId,
  type EntityCandidate,
  type EntityMatch,
} from './core/entityResolution.ts';
export {
  detectChanges,
  summarizeChanges,
  type ChangeSet,
  type TrackedField,
} from './core/changeDetection.ts';
export {
  findDuplicatePairs,
  type DuplicateCandidate,
  type DuplicateMatch,
} from './core/duplicateCheck.ts';
