-- Filmmaking Learning Hub (008) — idempotent for partial prior applies
-- Drop incomplete prior tables (safe for this feature migration only)
DROP TABLE IF EXISTS "FilmmakingVideoEvidence" CASCADE;
DROP TABLE IF EXISTS "FilmmakingVideoTopic" CASCADE;
DROP TABLE IF EXISTS "FilmmakingVideoDepartment" CASCADE;
DROP TABLE IF EXISTS "FilmmakingVideo" CASCADE;
DROP TABLE IF EXISTS "FilmmakingAgentRun" CASCADE;
DROP TABLE IF EXISTS "FilmmakingEducationalSource" CASCADE;
DROP TABLE IF EXISTS "FilmmakingSourcePriority" CASCADE;
DROP TABLE IF EXISTS "FilmmakingTopic" CASCADE;
DROP TABLE IF EXISTS "FilmmakingDepartment" CASCADE;

DO $$ BEGIN CREATE TYPE "LearningLanguage" AS ENUM ('ENGLISH', 'KANNADA', 'HINDI', 'TELUGU', 'TAMIL', 'MALAYALAM', 'OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "VideoPlatform" AS ENUM ('YOUTUBE', 'VIMEO', 'OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "VideoContentType" AS ENUM ('TUTORIAL', 'MASTERCLASS', 'WORKSHOP', 'LECTURE', 'COURSE', 'BREAKDOWN', 'SCENE_ANALYSIS', 'CASE_STUDY', 'INTERVIEW', 'DOCUMENTARY', 'OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "FilmmakingVideoStatus" AS ENUM ('DISCOVERED', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'UNAVAILABLE', 'ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "FilmmakingSourceType" AS ENUM ('OFFICIAL_INDUSTRY', 'FILM_SCHOOL', 'OFFICIAL_SOFTWARE_TRAINING', 'EDUCATIONAL_PLATFORM', 'ESTABLISHED_FILMMAKING_EDUCATOR', 'PROFESSIONAL_CREATOR', 'OPEN_EDUCATIONAL_RESOURCE', 'GENERAL_SOURCE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "FilmmakingAgentRunStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "FilmmakingDepartment" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameKn" TEXT,
    "descriptionEn" TEXT,
    "descriptionKn" TEXT,
    "icon" TEXT,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FilmmakingDepartment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingTopic" (
    "id" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameKn" TEXT,
    "descriptionEn" TEXT,
    "descriptionKn" TEXT,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FilmmakingTopic_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingSourcePriority" (
    "id" TEXT NOT NULL,
    "category" "FilmmakingSourceType" NOT NULL,
    "priorityScore" INTEGER NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FilmmakingSourcePriority_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingEducationalSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "websiteUrl" TEXT NOT NULL,
    "sourceType" "FilmmakingSourceType" NOT NULL,
    "authorityLevel" INTEGER NOT NULL DEFAULT 50,
    "official" BOOLEAN NOT NULL DEFAULT false,
    "languageSupport" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "departments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "youtubeChannelId" TEXT,
    "apiSupported" BOOLEAN NOT NULL DEFAULT false,
    "embeddingSupported" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "reliabilityScore" DECIMAL(5,2),
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FilmmakingEducationalSource_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingVideo" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleEn" TEXT,
    "titleKn" TEXT,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "descriptionEn" TEXT,
    "descriptionKn" TEXT,
    "platform" "VideoPlatform" NOT NULL,
    "externalVideoId" TEXT NOT NULL,
    "videoUrl" TEXT NOT NULL,
    "embedUrl" TEXT,
    "thumbnailUrl" TEXT,
    "channelName" TEXT,
    "channelUrl" TEXT,
    "channelId" TEXT,
    "language" "LearningLanguage" NOT NULL DEFAULT 'ENGLISH',
    "languageConfidence" DECIMAL(5,2),
    "durationSeconds" INTEGER,
    "publishedAt" TIMESTAMP(3),
    "contentType" "VideoContentType" NOT NULL DEFAULT 'TUTORIAL',
    "qualityScore" DECIMAL(5,2),
    "relevanceScore" DECIMAL(5,2),
    "isEducational" BOOLEAN NOT NULL DEFAULT false,
    "status" "FilmmakingVideoStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "sourceId" TEXT,
    "sourceUrl" TEXT,
    "discoveredAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "classificationReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FilmmakingVideo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingVideoDepartment" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "confidenceScore" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FilmmakingVideoDepartment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingVideoTopic" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "topicId" TEXT NOT NULL,
    "confidenceScore" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FilmmakingVideoTopic_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingVideoEvidence" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "evidenceType" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "evidenceText" TEXT,
    "confidenceScore" DECIMAL(5,2),
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FilmmakingVideoEvidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "FilmmakingAgentRun" (
    "id" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "status" "FilmmakingAgentRunStatus" NOT NULL DEFAULT 'RUNNING',
    "runType" TEXT,
    "configJson" JSONB,
    "queryCount" INTEGER NOT NULL DEFAULT 0,
    "discoveredCount" INTEGER NOT NULL DEFAULT 0,
    "educationalCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "approvedCount" INTEGER NOT NULL DEFAULT 0,
    "rejectedCount" INTEGER NOT NULL DEFAULT 0,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FilmmakingAgentRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingDepartment_code_key" ON "FilmmakingDepartment"("code");
CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingDepartment_slug_key" ON "FilmmakingDepartment"("slug");
CREATE INDEX IF NOT EXISTS "FilmmakingTopic_departmentId_idx" ON "FilmmakingTopic"("departmentId");
CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingTopic_departmentId_slug_key" ON "FilmmakingTopic"("departmentId", "slug");
CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingSourcePriority_category_key" ON "FilmmakingSourcePriority"("category");
CREATE INDEX IF NOT EXISTS "FilmmakingEducationalSource_sourceType_idx" ON "FilmmakingEducationalSource"("sourceType");
CREATE INDEX IF NOT EXISTS "FilmmakingEducationalSource_active_idx" ON "FilmmakingEducationalSource"("active");
CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingVideo_slug_key" ON "FilmmakingVideo"("slug");
CREATE INDEX IF NOT EXISTS "FilmmakingVideo_status_idx" ON "FilmmakingVideo"("status");
CREATE INDEX IF NOT EXISTS "FilmmakingVideo_language_idx" ON "FilmmakingVideo"("language");
CREATE INDEX IF NOT EXISTS "FilmmakingVideo_contentType_idx" ON "FilmmakingVideo"("contentType");
CREATE INDEX IF NOT EXISTS "FilmmakingVideo_sourceId_idx" ON "FilmmakingVideo"("sourceId");
CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingVideo_platform_externalVideoId_key" ON "FilmmakingVideo"("platform", "externalVideoId");
CREATE INDEX IF NOT EXISTS "FilmmakingVideoDepartment_departmentId_idx" ON "FilmmakingVideoDepartment"("departmentId");
CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingVideoDepartment_videoId_departmentId_key" ON "FilmmakingVideoDepartment"("videoId", "departmentId");
CREATE INDEX IF NOT EXISTS "FilmmakingVideoTopic_topicId_idx" ON "FilmmakingVideoTopic"("topicId");
CREATE UNIQUE INDEX IF NOT EXISTS "FilmmakingVideoTopic_videoId_topicId_key" ON "FilmmakingVideoTopic"("videoId", "topicId");
CREATE INDEX IF NOT EXISTS "FilmmakingVideoEvidence_videoId_idx" ON "FilmmakingVideoEvidence"("videoId");
CREATE INDEX IF NOT EXISTS "FilmmakingVideoEvidence_evidenceType_idx" ON "FilmmakingVideoEvidence"("evidenceType");
CREATE INDEX IF NOT EXISTS "FilmmakingAgentRun_status_idx" ON "FilmmakingAgentRun"("status");
CREATE INDEX IF NOT EXISTS "FilmmakingAgentRun_startedAt_idx" ON "FilmmakingAgentRun"("startedAt");

DO $$ BEGIN
  ALTER TABLE "FilmmakingTopic" ADD CONSTRAINT "FilmmakingTopic_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "FilmmakingDepartment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "FilmmakingVideo" ADD CONSTRAINT "FilmmakingVideo_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "FilmmakingEducationalSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "FilmmakingVideoDepartment" ADD CONSTRAINT "FilmmakingVideoDepartment_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "FilmmakingVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "FilmmakingVideoDepartment" ADD CONSTRAINT "FilmmakingVideoDepartment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "FilmmakingDepartment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "FilmmakingVideoTopic" ADD CONSTRAINT "FilmmakingVideoTopic_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "FilmmakingVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "FilmmakingVideoTopic" ADD CONSTRAINT "FilmmakingVideoTopic_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "FilmmakingTopic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "FilmmakingVideoEvidence" ADD CONSTRAINT "FilmmakingVideoEvidence_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "FilmmakingVideo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
