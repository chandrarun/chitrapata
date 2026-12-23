-- CreateTable
CREATE TABLE IF NOT EXISTS "MoviePoster" (
    "id" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "label" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MoviePoster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MoviePoster_movieId_idx" ON "MoviePoster"("movieId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "MoviePoster_movieId_isPrimary_idx" ON "MoviePoster"("movieId", "isPrimary");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "MoviePoster" ADD CONSTRAINT "MoviePoster_movieId_fkey"
    FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
