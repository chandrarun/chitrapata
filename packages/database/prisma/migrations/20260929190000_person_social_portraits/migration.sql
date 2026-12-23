-- Person social profile links + portrait provenance (people photo agent)
ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "wikipediaUrl" TEXT;
ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "instagramUrl" TEXT;
ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "twitterUrl" TEXT;
ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "imdbUrl" TEXT;
ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "portraitSource" TEXT;
ALTER TABLE "Person" ADD COLUMN IF NOT EXISTS "portraitAt" TIMESTAMP(3);
