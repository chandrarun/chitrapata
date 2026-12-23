-- AlterTable
ALTER TABLE "FilmmakingVideo" ADD COLUMN "learningNotes" TEXT;
ALTER TABLE "FilmmakingVideo" ADD COLUMN "reviewedBy" TEXT;
ALTER TABLE "FilmmakingVideo" ADD COLUMN "reviewedAt" TIMESTAMP(3);
ALTER TABLE "FilmmakingVideo" ADD COLUMN "removalRequestedAt" TIMESTAMP(3);
ALTER TABLE "FilmmakingVideo" ADD COLUMN "removalRequestNote" TEXT;
