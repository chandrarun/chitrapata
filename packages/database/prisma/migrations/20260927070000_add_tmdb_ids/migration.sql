-- AlterTable
ALTER TABLE "Movie" ADD COLUMN IF NOT EXISTS "tmdbId" INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS "Movie_tmdbId_key" ON "Movie"("tmdbId");

-- AlterTable
ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "tmdbId" INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS "Person_tmdbId_key" ON "Person"("tmdbId");
