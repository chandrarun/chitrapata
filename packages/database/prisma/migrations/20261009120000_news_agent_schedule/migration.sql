-- CreateEnum
CREATE TYPE "NewsAgentTriggerType" AS ENUM ('STARTUP', 'SCHEDULED', 'MANUAL');

-- CreateEnum
CREATE TYPE "NewsAgentRunStatus" AS ENUM ('RUNNING', 'SUCCESS', 'PARTIAL_SUCCESS', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "NewsAgentRun" (
    "id" TEXT NOT NULL,
    "triggerType" "NewsAgentTriggerType" NOT NULL,
    "status" "NewsAgentRunStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "sourcesAttempted" INTEGER NOT NULL DEFAULT 0,
    "sourcesSucceeded" INTEGER NOT NULL DEFAULT 0,
    "sourcesFailed" INTEGER NOT NULL DEFAULT 0,
    "itemsDiscovered" INTEGER NOT NULL DEFAULT 0,
    "itemsProcessed" INTEGER NOT NULL DEFAULT 0,
    "newArticles" INTEGER NOT NULL DEFAULT 0,
    "newEvents" INTEGER NOT NULL DEFAULT 0,
    "updatedEvents" INTEGER NOT NULL DEFAULT 0,
    "newConfirmations" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "errorSummary" TEXT,
    "sourceResults" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsAgentRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsAgentLock" (
    "id" TEXT NOT NULL,
    "holderRunId" TEXT,
    "holderProcessId" TEXT,
    "acquiredAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsAgentLock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NewsAgentRun_status_idx" ON "NewsAgentRun"("status");

-- CreateIndex
CREATE INDEX "NewsAgentRun_startedAt_idx" ON "NewsAgentRun"("startedAt");

-- CreateIndex
CREATE INDEX "NewsAgentRun_status_startedAt_idx" ON "NewsAgentRun"("status", "startedAt");
