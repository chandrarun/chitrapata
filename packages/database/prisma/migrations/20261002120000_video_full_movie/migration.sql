-- AlterEnum
ALTER TYPE "VideoType" ADD VALUE 'FULL_MOVIE';

-- CreateEnum
CREATE TYPE "VideoReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Video" ADD COLUMN "reviewStatus" "VideoReviewStatus" NOT NULL DEFAULT 'APPROVED';
ALTER TABLE "Video" ADD COLUMN "channelTitle" TEXT;
ALTER TABLE "Video" ADD COLUMN "durationSeconds" INTEGER;
ALTER TABLE "Video" ADD COLUMN "discoveredAt" TIMESTAMP(3);
ALTER TABLE "Video" ADD COLUMN "reviewedAt" TIMESTAMP(3);
ALTER TABLE "Video" ADD COLUMN "reviewNote" TEXT;

-- CreateIndex
CREATE INDEX "Video_movieId_type_reviewStatus_idx" ON "Video"("movieId", "type", "reviewStatus");
