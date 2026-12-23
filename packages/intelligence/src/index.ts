export { AGENT_ID, AGENT_NAME, DEFAULT_SOURCE_WEIGHTS, SAFE_AUTO_APPROVE_FIELDS, HIGH_IMPACT_FIELDS } from './config/sourceWeights.js';
export { normalizeText, similarity, slugify, monthBounds, currentTargetPeriod, hasKannadaScript } from './utils/normalize.js';
export { scoreConfidence, classifyConfidence, canAutoApprove, evidenceHash, getSourceWeight } from './services/confidence.js';
export {
  decideReleaseDateUpdate,
  qualifiesAsReleasedToday,
  isCanonicalReleaseSource,
  CANONICAL_RELEASE_SOURCE_TYPES,
  EVIDENCE_ONLY_RELEASE_SOURCE_TYPES,
} from './services/releaseDateAuthority.js';
export type { ReleaseDateClaim, CanonicalReleaseDecision } from './services/releaseDateAuthority.js';
export { classifyKannadaFilm, interpretProductionPhrase } from './services/kannadaClassifier.js';
export { matchMovieEntity, matchPersonName } from './services/entityResolution.js';
export { detectChanges, detectConflicts } from './services/changeDetection.js';
export { discoverFromTmdb, ensureTmdbSource, discoverFromPublications } from './discovery/tmdb.js';
export {
  discoverFromToiKannadaMovies,
  ensureToiKannadaMoviesSource,
  parseToiKannadaMoviesHtml,
  parseToiReleaseDate,
  TOI_KANNADA_MOVIES_URL,
  TOI_KANNADA_SOURCE_NAME,
} from './discovery/toiKannadaMovies.js';
export {
  lookupWikidataByTmdbIds,
  lookupWikidataByImdbIds,
} from './discovery/wikidata.js';
export type { WikidataFilmClaim } from './discovery/wikidata.js';
export {
  buildOpenYearDirectory,
  discoverKannadaFilmsFromWikidata,
  discoverKannadaFilmsFromWikipedia,
  mergeDirectoryFilms,
} from './discovery/yearDirectory.js';
export type { DirectoryFilm } from './discovery/yearDirectory.js';
export {
  discoverInProductionFromGoogle,
  ensureGoogleSources,
  extractFilmTitleFromHeadline,
  isOfficialMediaReleaseHeadline,
  isProductionCommencementHeadline,
  googleProductionQueries,
} from './discovery/google.js';
export type { GoogleDiscoveredFilm } from './discovery/google.js';
export {
  discoverKannadaPeopleFromGoogle,
  ensurePeopleDiscoverySources,
  extractPersonNameFromHeadline,
  extractPersonNamesFromHeadline,
  googlePeopleQueries,
} from './discovery/people.js';
export type { DiscoveredPerson } from './discovery/people.js';
export {
  collectKannadaNewsItems,
  defaultNewsFeedSources,
  classifyNewsCategory,
  isKannadaCinemaNews,
  extractEntitiesFromHeadline,
} from './discovery/news.js';
export type { NewsRssItem, NewsFeedSource } from './discovery/news.js';
export { runNewsAgent, verifyNewsSource } from './agent/newsRunner.js';
export type { NewsAgentOptions, NewsAgentStats } from './agent/newsRunner.js';
export {
  runCatalogueEnrichment,
  backfillCatalogueFromNews,
  hasCreateDiscriminator,
  isNameOnlyPersonCredit,
  extractDiscoveryCandidatesFromNewsItems,
  extractDiscoveryCandidatesFromNewsItemsAsync,
  extractYearFromText,
  emptyCatalogueStats,
  applyPublicationAction,
  CATALOGUE_CANDIDATE_CAP,
} from './agent/catalogueEnrichment.js';
export type {
  DiscoveryCandidate,
  CatalogueEnrichmentStats,
  CatalogueOutcomeSample,
  MovieCatalogueOutcome,
  CatalogueBackfillOptions,
  CatalogueBackfillResult,
  RunCatalogueEnrichmentOptions,
} from './agent/catalogueEnrichment.js';
export {
  extractMovieTitleDecision,
  isRejectedTitleCandidate,
  emptyExtraction,
  MIN_CREATE_TITLE_CONFIDENCE,
} from './discovery/movieTitleExtraction.js';
export type {
  MovieTitleExtraction,
  MovieContentType,
  MovieDevelopmentType,
} from './discovery/movieTitleExtraction.js';
export { fetchArticlePageEvidence } from './discovery/articlePage.js';
export type { ArticlePageEvidence } from './discovery/articlePage.js';
export { auditPendingMovieTitles } from './agent/pendingTitleAudit.js';
export type {
  PendingTitleAuditResult,
  PendingTitleAuditRow,
} from './agent/pendingTitleAudit.js';
export {
  emitNotification,
  drainNotificationOutbox,
  emptyNotificationEmitStats,
  mergeEmitResult,
  notificationHref,
} from './notifications/emit.js';
export type {
  EmitNotificationInput,
  EmitNotificationResult,
  NotificationEmitStats,
} from './notifications/emit.js';
export {
  buildDedupeKey,
  mapChangedFieldsToType,
  notificationTitle,
  NOTIFICATION_TYPES,
} from './notifications/categories.js';
export {
  parseNewsAgentConfig,
  scheduleNewsAgentRuns,
  executeNewsAgentRun,
  getNewsAgentStatus,
  getNewsAgentSchedulerSnapshot,
  mapStatsToRunCounters,
  deriveRunStatus,
  buildSourceResults,
  persistSkippedRun,
  NewsAgentBusyError,
  setNewsAgentSchedulerClockForTests,
  resetNewsAgentSchedulerForTests,
} from './agent/newsScheduler.js';
export type {
  NewsAgentConfig,
  NewsAgentStatusPayload,
  NewsAgentSourceResult,
  ExecuteNewsAgentResult,
} from './agent/newsScheduler.js';
export { newsAgentLog } from './agent/newsAgentLog.js';
export {
  acquireNewsAgentLock,
  releaseNewsAgentLock,
  resetNewsAgentProcessLockForTests,
  NEWS_AGENT_LOCK_ID,
  NEWS_AGENT_LOCK_TTL_MS,
} from './agent/newsAgentLock.js';
export { runFullMovieAgent } from './agent/fullMovieRunner.js';
export type {
  FullMovieAgentOptions,
  FullMovieAgentStats,
  FullMovieAgentHitSample,
  FullMovieAgentMissingSample,
} from './agent/fullMovieRunner.js';
export {
  runFilmmakingAgent,
  getFilmmakingAgentStatus,
  stopFilmmakingAgent,
} from './agent/filmmakingRunner.js';
export type {
  FilmmakingAgentAction,
  FilmmakingAgentOptions,
  FilmmakingAgentResult,
  FilmmakingAgentStatus,
} from './agent/filmmakingRunner.js';
export {
  isFilmmakingBrowserScrapeEnabled,
  isFilmmakingYoutubeVideosListEnabled,
  isFilmmakingYoutubeSearchDiscoveryEnabled,
  filmmakingDiscoveryDisabledMessage,
  FILMMAKING_DISCOVERY_DISABLED_CODE,
  FILMMAKING_SCRAPE_DISABLED_CODE,
} from './agent/filmmakingCollectionPolicy.js';
export { runFilmmakingBrowserScrape } from './agent/filmmakingBrowserScrape.js';
export {
  hasFilmmakingYoutubeApi,
  searchFilmmakingYoutube,
  fetchFilmmakingYoutubeVideos,
  youtubeThumbUrl,
  youtubeWatchUrl,
  youtubeEmbedUrl,
} from '@chitrapata/database';
export { runMonthlyIntelligence } from './agent/runner.js';
export type { RunOptions } from './agent/runner.js';
export { buildMonthlyReport } from './agent/report.js';
export { seedIntelligenceSources } from './seed/sources.js';
export { runDailyIntelligence } from './agent/dailyRunner.js';
export type { DailyRunOptions, DailyPhase } from './agent/dailyRunner.js';
export { seedCitiesAndTheatreSources, KARNATAKA_CITIES } from './seed/cities.js';
export {
  istDateString,
  istDayStart,
  istHour,
  istMinute,
  daysAgoIst,
  showDateTimeIst,
  parseDailyScheduleFromEnv,
  DEFAULT_DAILY_SCHEDULE,
  THEATRE_TIMEZONE,
} from './utils/ist.js';

export * from './social/index.js';

export {
  AGENT_IDS,
  MANAGED_AGENTS,
  getManagedAgent,
  isManagedAgentId,
  listManagedAgents,
} from './agent/agentRegistry.js';
export type {
  AgentCategory,
  AgentTriggerType,
  ManagedAgentDefinition,
  ManagedAgentId,
} from './agent/agentRegistry.js';
export {
  AGENT_DISABLED_REASON,
  AGENT_CONFIG_UNAVAILABLE_REASON,
  AGENT_UNKNOWN_REASON,
  AgentDisabledError,
  AgentConfigUnavailableError,
  AgentUnknownError,
  ensureAgentConfigurations,
  checkAgentExecutionAllowed,
  assertAgentExecutionAllowed,
  isAgentEnabled,
  recordAgentExecutionSkip,
} from './agent/agentExecutionGuard.js';
export type {
  AgentSkipReason,
  AgentExecutionDecision,
} from './agent/agentExecutionGuard.js';
export {
  listManagedAgentStatuses,
  getManagedAgentStatus,
  setAgentEnabled,
  getAgentExecutionHistory,
} from './agent/agentManagement.js';
export type {
  AgentConfigStatus,
  AgentRuntimeStatus,
  ManagedAgentStatus,
  AgentExecutionHistoryItem,
  SetAgentEnabledResult,
} from './agent/agentManagement.js';
