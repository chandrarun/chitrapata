-- CreateEnum
CREATE TYPE "ScriptType" AS ENUM ('SCREENPLAY', 'DIALOGUE', 'TREATMENT', 'SYNOPSIS', 'OTHER');

-- CreateTable
CREATE TABLE "Script" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleKn" TEXT,
    "summaryEn" TEXT,
    "summaryKn" TEXT,
    "pdfUrl" TEXT NOT NULL,
    "type" "ScriptType" NOT NULL DEFAULT 'SCREENPLAY',
    "language" TEXT NOT NULL DEFAULT 'kn',
    "pageCount" INTEGER,
    "year" INTEGER,
    "writers" TEXT,
    "movieId" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Script_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Script_slug_key" ON "Script"("slug");

-- CreateIndex
CREATE INDEX "Script_type_idx" ON "Script"("type");

-- CreateIndex
CREATE INDEX "Script_movieId_idx" ON "Script"("movieId");

-- CreateIndex
CREATE INDEX "Script_publishedAt_idx" ON "Script"("publishedAt");

-- CreateIndex
CREATE INDEX "Script_featured_idx" ON "Script"("featured");

-- AddForeignKey
ALTER TABLE "Script" ADD CONSTRAINT "Script_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE SET NULL ON UPDATE CASCADE;
