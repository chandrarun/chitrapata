-- Movie publication gate + NewsAgentRun catalogue counters (010-movie-catalogue-discovery)
CREATE TYPE "MoviePublicationStatus" AS ENUM ('PUBLIC', 'PENDING_REVIEW', 'REJECTED');

ALTER TABLE "Movie" ADD COLUMN "publicationStatus" "MoviePublicationStatus" NOT NULL DEFAULT 'PUBLIC';

CREATE INDEX "Movie_publicationStatus_idx" ON "Movie"("publicationStatus");

ALTER TABLE "NewsAgentRun" ADD COLUMN "moviesDiscovered" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "moviesCreated" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "moviesEnriched" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "fieldsChanged" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "moviesSkipped" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "peopleLinked" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "peopleSkipped" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "conflictsDetected" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "NewsAgentRun" ADD COLUMN "updatesProposed" INTEGER NOT NULL DEFAULT 0;