-- Admin notifications (011-agent-notifications)
CREATE TYPE "NotificationType" AS ENUM ('NEW_MOVIE', 'MOVIE_DETAILS_UPDATED', 'CAST_CREW_UPDATED', 'RELEASE_DATE_UPDATED', 'TRAILER_POSTER_RELEASED', 'THEATRICAL_RELEASE_UPDATED', 'OTT_RELEASE_UPDATED', 'IMPORTANT_CINEMA_NEWS');
CREATE TYPE "NotificationEntityType" AS ENUM ('MOVIE', 'PERSON', 'NEWS', 'EVENT');

ALTER TABLE "NewsAgentRun" ADD COLUMN "notificationsCreated" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "notificationsSkipped" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "notificationsFailed" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "entityType" "NotificationEntityType" NOT NULL,
    "entityId" TEXT NOT NULL,
    "entitySlug" TEXT,
    "imageUrl" TEXT,
    "sourceUrl" TEXT,
    "sourceName" TEXT,
    "verificationStatus" "VerificationStatus",
    "deduplicationKey" TEXT NOT NULL,
    "metadata" JSONB,
    "newsAgentRunId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Notification_deduplicationKey_key" ON "Notification"("deduplicationKey");
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");
CREATE INDEX "Notification_entityType_entityId_idx" ON "Notification"("entityType", "entityId");
CREATE INDEX "Notification_type_createdAt_idx" ON "Notification"("type", "createdAt");

CREATE TABLE "NotificationRead" (
    "id" TEXT NOT NULL,
    "notificationId" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotificationRead_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NotificationRead_notificationId_adminUserId_key" ON "NotificationRead"("notificationId", "adminUserId");
CREATE INDEX "NotificationRead_adminUserId_readAt_idx" ON "NotificationRead"("adminUserId", "readAt");

ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NotificationRead" ADD CONSTRAINT "NotificationRead_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "NotificationOutbox" (
    "id" TEXT NOT NULL,
    "deduplicationKey" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    CONSTRAINT "NotificationOutbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NotificationOutbox_deduplicationKey_key" ON "NotificationOutbox"("deduplicationKey");
CREATE INDEX "NotificationOutbox_processedAt_createdAt_idx" ON "NotificationOutbox"("processedAt", "createdAt");