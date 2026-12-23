-- Social Identity Intelligence

-- AlterEnum SourceType
ALTER TYPE "SourceType" ADD VALUE IF NOT EXISTS 'SEARCH_ENGINE';
ALTER TYPE "SourceType" ADD VALUE IF NOT EXISTS 'COMMUNITY';

-- AlterEnum AgentRunType
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_DISCOVERY';
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_ACCOUNT_VALIDATION';
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_EVIDENCE_COLLECTION';
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_IDENTITY_RESOLUTION';
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_VERIFICATION';
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_ACCOUNT_HEALTH';
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_HANDLE_CHANGE_DETECTION';
ALTER TYPE "AgentRunType" ADD VALUE IF NOT EXISTS 'SOCIAL_REVIEW_NOTIFICATION';

CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'FACEBOOK', 'YOUTUBE', 'X', 'THREADS', 'WEBSITE');
CREATE TYPE "SocialAccountType" AS ENUM ('PERSONAL', 'PROFESSIONAL', 'PRODUCTION', 'OFFICIAL_MOVIE', 'OTHER');
CREATE TYPE "SocialVerificationStatus" AS ENUM ('VERIFIED_OFFICIAL', 'LIKELY_OFFICIAL', 'NEEDS_REVIEW', 'UNVERIFIED', 'REJECTED', 'INACTIVE');
CREATE TYPE "SocialEvidenceType" AS ENUM (
  'OFFICIAL_WEBSITE_LINK', 'PERSON_CLAIM', 'OFFICIAL_PRODUCTION_HOUSE_LINK', 'OFFICIAL_MOVIE_ACCOUNT_LINK',
  'OFFICIAL_DISTRIBUTOR_LINK', 'OFFICIAL_INDUSTRY_ORGANIZATION_LINK', 'CROSS_PLATFORM_REFERENCE',
  'VERIFIED_PLATFORM_ACCOUNT', 'IDENTITY_MATCH', 'BIO_MATCH', 'PHOTO_MATCH', 'FILMOGRAPHY_MATCH',
  'CONTACT_LINK', 'MEDIA_PUBLICATION_REFERENCE', 'SEARCH_DISCOVERY', 'FAN_PAGE_REFERENCE',
  'STRUCTURED_DATABASE_REFERENCE', 'OTHER'
);
CREATE TYPE "SocialEvidenceSourceType" AS ENUM ('PRIMARY', 'OFFICIAL', 'INDUSTRY', 'NEWS', 'STRUCTURED_DATABASE', 'SEARCH', 'COMMUNITY');
CREATE TYPE "ProfileClaimStatus" AS ENUM ('PENDING', 'IDENTITY_VERIFICATION', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'EXPIRED');

CREATE TABLE "PersonSocialAccount" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "platform" "SocialPlatform" NOT NULL,
    "handle" TEXT,
    "profileUrl" TEXT NOT NULL,
    "platformUserId" TEXT,
    "accountType" "SocialAccountType" NOT NULL DEFAULT 'PERSONAL',
    "verificationStatus" "SocialVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "confidenceScore" DECIMAL(5,2),
    "displayName" TEXT,
    "bio" TEXT,
    "profileImageUrl" TEXT,
    "followersCount" BIGINT,
    "followingCount" BIGINT,
    "isPrivate" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "publicDisplayApproved" BOOLEAN NOT NULL DEFAULT false,
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastVerifiedAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonSocialAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SocialAccountEvidence" (
    "id" TEXT NOT NULL,
    "socialAccountId" TEXT NOT NULL,
    "evidenceType" "SocialEvidenceType" NOT NULL,
    "sourceType" "SocialEvidenceSourceType" NOT NULL,
    "sourceUrl" TEXT,
    "sourceName" TEXT,
    "evidenceDescription" TEXT NOT NULL,
    "evidenceStrength" DECIMAL(5,2) NOT NULL,
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialAccountEvidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SocialAccountVerificationHistory" (
    "id" TEXT NOT NULL,
    "socialAccountId" TEXT NOT NULL,
    "previousStatus" "SocialVerificationStatus",
    "newStatus" "SocialVerificationStatus" NOT NULL,
    "previousScore" DECIMAL(5,2),
    "newScore" DECIMAL(5,2),
    "reason" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SocialAccountVerificationHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SocialAccountHandleHistory" (
    "id" TEXT NOT NULL,
    "socialAccountId" TEXT NOT NULL,
    "oldHandle" TEXT,
    "newHandle" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT,

    CONSTRAINT "SocialAccountHandleHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfileClaim" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "claimantId" TEXT,
    "submittedAccounts" JSONB NOT NULL,
    "verificationMethod" TEXT,
    "status" "ProfileClaimStatus" NOT NULL DEFAULT 'PENDING',
    "evidence" JSONB,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileClaim_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PersonSocialAccount_platform_profileUrl_key" ON "PersonSocialAccount"("platform", "profileUrl");
CREATE UNIQUE INDEX "PersonSocialAccount_platform_platformUserId_key" ON "PersonSocialAccount"("platform", "platformUserId");
CREATE INDEX "PersonSocialAccount_personId_idx" ON "PersonSocialAccount"("personId");
CREATE INDEX "PersonSocialAccount_platform_idx" ON "PersonSocialAccount"("platform");
CREATE INDEX "PersonSocialAccount_verificationStatus_idx" ON "PersonSocialAccount"("verificationStatus");

CREATE INDEX "SocialAccountEvidence_socialAccountId_idx" ON "SocialAccountEvidence"("socialAccountId");
CREATE INDEX "SocialAccountEvidence_evidenceType_idx" ON "SocialAccountEvidence"("evidenceType");

CREATE INDEX "SocialAccountVerificationHistory_socialAccountId_idx" ON "SocialAccountVerificationHistory"("socialAccountId");
CREATE INDEX "SocialAccountVerificationHistory_createdAt_idx" ON "SocialAccountVerificationHistory"("createdAt");

CREATE INDEX "SocialAccountHandleHistory_socialAccountId_idx" ON "SocialAccountHandleHistory"("socialAccountId");

CREATE INDEX "ProfileClaim_personId_idx" ON "ProfileClaim"("personId");
CREATE INDEX "ProfileClaim_status_idx" ON "ProfileClaim"("status");

ALTER TABLE "PersonSocialAccount" ADD CONSTRAINT "PersonSocialAccount_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialAccountEvidence" ADD CONSTRAINT "SocialAccountEvidence_socialAccountId_fkey" FOREIGN KEY ("socialAccountId") REFERENCES "PersonSocialAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialAccountVerificationHistory" ADD CONSTRAINT "SocialAccountVerificationHistory_socialAccountId_fkey" FOREIGN KEY ("socialAccountId") REFERENCES "PersonSocialAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SocialAccountHandleHistory" ADD CONSTRAINT "SocialAccountHandleHistory_socialAccountId_fkey" FOREIGN KEY ("socialAccountId") REFERENCES "PersonSocialAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfileClaim" ADD CONSTRAINT "ProfileClaim_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;
