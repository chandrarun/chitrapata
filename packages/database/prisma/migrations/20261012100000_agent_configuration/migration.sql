-- Admin agent enable/disable control (authoritative execution switch)

CREATE TABLE "AgentConfiguration" (
    "agentId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "AgentConfiguration_pkey" PRIMARY KEY ("agentId")
);

CREATE TABLE "AgentConfigurationAudit" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "previousEnabled" BOOLEAN NOT NULL,
    "newEnabled" BOOLEAN NOT NULL,
    "changedById" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "AgentConfigurationAudit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AgentExecutionEvent" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "executionId" TEXT,
    "triggerType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "skipReason" TEXT,
    "errorSummary" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "AgentExecutionEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AgentConfiguration_enabled_idx" ON "AgentConfiguration"("enabled");

CREATE INDEX "AgentConfigurationAudit_agentId_changedAt_idx" ON "AgentConfigurationAudit"("agentId", "changedAt");
CREATE INDEX "AgentConfigurationAudit_changedAt_idx" ON "AgentConfigurationAudit"("changedAt");

CREATE INDEX "AgentExecutionEvent_agentId_startedAt_idx" ON "AgentExecutionEvent"("agentId", "startedAt");
CREATE INDEX "AgentExecutionEvent_status_startedAt_idx" ON "AgentExecutionEvent"("status", "startedAt");
CREATE INDEX "AgentExecutionEvent_skipReason_idx" ON "AgentExecutionEvent"("skipReason");

ALTER TABLE "AgentConfiguration" ADD CONSTRAINT "AgentConfiguration_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AgentConfigurationAudit" ADD CONSTRAINT "AgentConfigurationAudit_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgentConfiguration"("agentId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AgentConfigurationAudit" ADD CONSTRAINT "AgentConfigurationAudit_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed registered agents as enabled (preserve existing production behavior).
-- Rows are also ensured at API boot; this makes first deploy safe before boot.
INSERT INTO "AgentConfiguration" ("agentId", "enabled", "createdAt", "updatedAt") VALUES
  ('cinema-intelligence-monthly', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('cinema-intelligence-daily', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('news-agent', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('full-movie-agent', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('filmmaking-agent', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('social-health', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('social-discovery', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('youtube-url-scraper', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("agentId") DO NOTHING;
