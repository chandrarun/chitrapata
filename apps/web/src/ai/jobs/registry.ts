export const JOB_NAMES = [
  'news-discovery',
  'movie-monitor',
  'people-monitor',
  'release-calendar-monitor',
  'production-status-monitor',
  'interview-discovery',
  'gallery-discovery',
  'duplicate-detection',
  'source-health-check',
  'database-consistency-check',
] as const;

export type JobName = (typeof JOB_NAMES)[number];

export type JobSchedule = 'hourly' | 'daily' | 'weekly' | 'manual';

export interface JobDefinition {
  name: JobName;
  description: string;
  agent: string;
  schedule: JobSchedule;
  enabled: boolean;
}

export const JOB_REGISTRY: Record<JobName, JobDefinition> = {
  'news-discovery': {
    name: 'news-discovery',
    description: 'Discover and classify new Kannada cinema articles for editorial intake.',
    agent: 'NewsDiscoveryAgent',
    schedule: 'hourly',
    enabled: false,
  },
  'movie-monitor': {
    name: 'movie-monitor',
    description: 'Monitor sources for new or updated movie metadata proposals.',
    agent: 'MovieIntelligenceAgent',
    schedule: 'daily',
    enabled: false,
  },
  'people-monitor': {
    name: 'people-monitor',
    description: 'Track artist and technician profile updates from interviews and news.',
    agent: 'PeopleIntelligenceAgent',
    schedule: 'daily',
    enabled: false,
  },
  'release-calendar-monitor': {
    name: 'release-calendar-monitor',
    description: 'Extract and validate release date changes for the calendar.',
    agent: 'ReleaseCalendarAgent',
    schedule: 'daily',
    enabled: false,
  },
  'production-status-monitor': {
    name: 'production-status-monitor',
    description: 'Detect production stage transitions for tracked films.',
    agent: 'ProductionTrackerAgent',
    schedule: 'daily',
    enabled: false,
  },
  'interview-discovery': {
    name: 'interview-discovery',
    description: 'Extract testimonial-ready quotes from interviews and press meets.',
    agent: 'TestimonialAgent',
    schedule: 'weekly',
    enabled: false,
  },
  'gallery-discovery': {
    name: 'gallery-discovery',
    description: 'Propose gallery images from event and promotional coverage.',
    agent: 'GalleryDiscoveryAgent',
    schedule: 'weekly',
    enabled: false,
  },
  'duplicate-detection': {
    name: 'duplicate-detection',
    description: 'Surface likely duplicate movie/person/news records.',
    agent: 'DuplicateDetectionAgent',
    schedule: 'weekly',
    enabled: false,
  },
  'source-health-check': {
    name: 'source-health-check',
    description: 'Probe intelligence source availability and latency.',
    agent: 'SourceHealthAgent',
    schedule: 'hourly',
    enabled: false,
  },
  'database-consistency-check': {
    name: 'database-consistency-check',
    description: 'Scan referential integrity across Chitrapata entities.',
    agent: 'DatabaseConsistencyAgent',
    schedule: 'daily',
    enabled: false,
  },
};

export function isJobName(value: string): value is JobName {
  return (JOB_NAMES as readonly string[]).includes(value);
}

export function getJob(name: JobName): JobDefinition {
  return JOB_REGISTRY[name];
}

export function listJobs(includeDisabled = false): JobDefinition[] {
  return JOB_NAMES.map((name) => JOB_REGISTRY[name]).filter(
    (job) => includeDisabled || job.enabled,
  );
}
