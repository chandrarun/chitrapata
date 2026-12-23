-- CreateEnum
CREATE TYPE "MovieStatus" AS ENUM ('ANNOUNCED', 'PRE_PRODUCTION', 'SHOOTING', 'SHOOTING_COMPLETED', 'POST_PRODUCTION', 'READY', 'RELEASED', 'THEATRICAL', 'OTT', 'COMPLETED');

-- CreateEnum
CREATE TYPE "PersonProfession" AS ENUM ('ACTOR', 'ACTRESS', 'DIRECTOR', 'WRITER', 'PRODUCER', 'CINEMATOGRAPHER', 'EDITOR', 'MUSIC_DIRECTOR', 'SOUND_DESIGNER', 'PRODUCTION_DESIGNER', 'COSTUME_DESIGNER', 'MAKEUP_ARTIST', 'VFX', 'STUNT_COORDINATOR', 'CHOREOGRAPHER', 'OTHER_TECHNICIAN');

-- CreateEnum
CREATE TYPE "NewsCategory" AS ENUM ('LATEST', 'CASTING', 'SHOOTING', 'PRODUCTION', 'RELEASES', 'OTT', 'THEATRE', 'INTERVIEWS', 'EVENTS', 'INDUSTRY');

-- CreateEnum
CREATE TYPE "GalleryCategory" AS ENUM ('MOVIES', 'ACTORS', 'ACTRESSES', 'DIRECTORS', 'BEHIND_THE_SCENES', 'EVENTS', 'POSTERS', 'ARCHIVE');

-- CreateEnum
CREATE TYPE "CalendarEventType" AS ENUM ('RELEASE', 'TEASER', 'TRAILER', 'AUDIO_LAUNCH', 'FIRST_LOOK', 'EVENT', 'AWARD', 'INDUSTRY');

-- CreateEnum
CREATE TYPE "SourceType" AS ENUM ('NEWS', 'OFFICIAL', 'PRODUCTION', 'YOUTUBE', 'SOCIAL', 'DATABASE', 'PRESS');

-- CreateEnum
CREATE TYPE "VideoType" AS ENUM ('TEASER', 'TRAILER', 'SONG', 'INTERVIEW', 'OTHER');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('ADMIN', 'EDITOR');

-- CreateTable
CREATE TABLE "Movie" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleKn" TEXT,
    "synopsisEn" TEXT,
    "synopsisKn" TEXT,
    "posterUrl" TEXT,
    "backdropUrl" TEXT,
    "status" "MovieStatus" NOT NULL DEFAULT 'ANNOUNCED',
    "certification" TEXT,
    "runtimeMinutes" INTEGER,
    "releaseDate" TIMESTAMP(3),
    "expectedRelease" TIMESTAMP(3),
    "language" TEXT NOT NULL DEFAULT 'kn',
    "year" INTEGER,
    "rating" DOUBLE PRECISION,
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Movie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Genre" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameKn" TEXT,

    CONSTRAINT "Genre_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovieGenre" (
    "movieId" TEXT NOT NULL,
    "genreId" TEXT NOT NULL,

    CONSTRAINT "MovieGenre_pkey" PRIMARY KEY ("movieId","genreId")
);

-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameKn" TEXT,
    "bioEn" TEXT,
    "bioKn" TEXT,
    "portraitUrl" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonRole" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "profession" "PersonProfession" NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PersonRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovieCast" (
    "id" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "character" TEXT,
    "billing" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MovieCast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovieCrew" (
    "id" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "role" "PersonProfession" NOT NULL,
    "credit" TEXT,

    CONSTRAINT "MovieCrew_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionCompany" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameKn" TEXT,
    "logoUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionCompany_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovieProductionCompany" (
    "movieId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,

    CONSTRAINT "MovieProductionCompany_pkey" PRIMARY KEY ("movieId","companyId")
);

-- CreateTable
CREATE TABLE "Source" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT,
    "type" "SourceType" NOT NULL DEFAULT 'NEWS',
    "reliability" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsArticle" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "headlineEn" TEXT NOT NULL,
    "headlineKn" TEXT,
    "summaryEn" TEXT,
    "summaryKn" TEXT,
    "bodyEn" TEXT,
    "bodyKn" TEXT,
    "imageUrl" TEXT,
    "category" "NewsCategory" NOT NULL DEFAULT 'LATEST',
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "sourceId" TEXT,
    "sourceUrl" TEXT,
    "movieId" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "isDemo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsArticle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NewsArticlePerson" (
    "newsId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,

    CONSTRAINT "NewsArticlePerson_pkey" PRIMARY KEY ("newsId","personId")
);

-- CreateTable
CREATE TABLE "Gallery" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleKn" TEXT,
    "description" TEXT,
    "category" "GalleryCategory" NOT NULL DEFAULT 'MOVIES',
    "coverUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Gallery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryImage" (
    "id" TEXT NOT NULL,
    "galleryId" TEXT,
    "movieId" TEXT,
    "src" TEXT NOT NULL,
    "thumbUrl" TEXT,
    "altEn" TEXT,
    "altKn" TEXT,
    "captionEn" TEXT,
    "captionKn" TEXT,
    "credit" TEXT,
    "category" "GalleryCategory" NOT NULL DEFAULT 'MOVIES',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GalleryImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GalleryImagePerson" (
    "imageId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,

    CONSTRAINT "GalleryImagePerson_pkey" PRIMARY KEY ("imageId","personId")
);

-- CreateTable
CREATE TABLE "CalendarEvent" (
    "id" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleKn" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "eventType" "CalendarEventType" NOT NULL,
    "movieId" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MovieEvent" (
    "id" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "labelEn" TEXT NOT NULL,
    "labelKn" TEXT,
    "occurredAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "MovieEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionTimelineItem" (
    "id" TEXT NOT NULL,
    "movieId" TEXT NOT NULL,
    "status" "MovieStatus" NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "occurredAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductionTimelineItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Video" (
    "id" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleKn" TEXT,
    "type" "VideoType" NOT NULL DEFAULT 'TRAILER',
    "thumbnailUrl" TEXT,
    "url" TEXT NOT NULL,
    "movieId" TEXT,
    "personId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Video_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL DEFAULT 'EDITOR',
    "passwordHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Movie_slug_key" ON "Movie"("slug");

-- CreateIndex
CREATE INDEX "Movie_status_idx" ON "Movie"("status");

-- CreateIndex
CREATE INDEX "Movie_releaseDate_idx" ON "Movie"("releaseDate");

-- CreateIndex
CREATE INDEX "Movie_featured_idx" ON "Movie"("featured");

-- CreateIndex
CREATE UNIQUE INDEX "Genre_slug_key" ON "Genre"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Person_slug_key" ON "Person"("slug");

-- CreateIndex
CREATE INDEX "Person_featured_idx" ON "Person"("featured");

-- CreateIndex
CREATE INDEX "PersonRole_profession_idx" ON "PersonRole"("profession");

-- CreateIndex
CREATE UNIQUE INDEX "PersonRole_personId_profession_key" ON "PersonRole"("personId", "profession");

-- CreateIndex
CREATE INDEX "MovieCast_movieId_idx" ON "MovieCast"("movieId");

-- CreateIndex
CREATE INDEX "MovieCast_personId_idx" ON "MovieCast"("personId");

-- CreateIndex
CREATE INDEX "MovieCrew_movieId_idx" ON "MovieCrew"("movieId");

-- CreateIndex
CREATE INDEX "MovieCrew_personId_idx" ON "MovieCrew"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionCompany_slug_key" ON "ProductionCompany"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "NewsArticle_slug_key" ON "NewsArticle"("slug");

-- CreateIndex
CREATE INDEX "NewsArticle_category_idx" ON "NewsArticle"("category");

-- CreateIndex
CREATE INDEX "NewsArticle_publishedAt_idx" ON "NewsArticle"("publishedAt");

-- CreateIndex
CREATE INDEX "NewsArticle_movieId_idx" ON "NewsArticle"("movieId");

-- CreateIndex
CREATE UNIQUE INDEX "Gallery_slug_key" ON "Gallery"("slug");

-- CreateIndex
CREATE INDEX "Gallery_category_idx" ON "Gallery"("category");

-- CreateIndex
CREATE INDEX "GalleryImage_galleryId_idx" ON "GalleryImage"("galleryId");

-- CreateIndex
CREATE INDEX "GalleryImage_movieId_idx" ON "GalleryImage"("movieId");

-- CreateIndex
CREATE INDEX "GalleryImage_category_idx" ON "GalleryImage"("category");

-- CreateIndex
CREATE INDEX "CalendarEvent_date_idx" ON "CalendarEvent"("date");

-- CreateIndex
CREATE INDEX "CalendarEvent_eventType_idx" ON "CalendarEvent"("eventType");

-- CreateIndex
CREATE INDEX "MovieEvent_movieId_idx" ON "MovieEvent"("movieId");

-- CreateIndex
CREATE INDEX "ProductionTimelineItem_movieId_idx" ON "ProductionTimelineItem"("movieId");

-- CreateIndex
CREATE INDEX "Video_movieId_idx" ON "Video"("movieId");

-- CreateIndex
CREATE INDEX "Video_personId_idx" ON "Video"("personId");

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");

-- AddForeignKey
ALTER TABLE "MovieGenre" ADD CONSTRAINT "MovieGenre_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieGenre" ADD CONSTRAINT "MovieGenre_genreId_fkey" FOREIGN KEY ("genreId") REFERENCES "Genre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonRole" ADD CONSTRAINT "PersonRole_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieCast" ADD CONSTRAINT "MovieCast_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieCast" ADD CONSTRAINT "MovieCast_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieCrew" ADD CONSTRAINT "MovieCrew_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieCrew" ADD CONSTRAINT "MovieCrew_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieProductionCompany" ADD CONSTRAINT "MovieProductionCompany_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieProductionCompany" ADD CONSTRAINT "MovieProductionCompany_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "ProductionCompany"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsArticle" ADD CONSTRAINT "NewsArticle_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsArticle" ADD CONSTRAINT "NewsArticle_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsArticlePerson" ADD CONSTRAINT "NewsArticlePerson_newsId_fkey" FOREIGN KEY ("newsId") REFERENCES "NewsArticle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsArticlePerson" ADD CONSTRAINT "NewsArticlePerson_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryImage" ADD CONSTRAINT "GalleryImage_galleryId_fkey" FOREIGN KEY ("galleryId") REFERENCES "Gallery"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryImage" ADD CONSTRAINT "GalleryImage_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryImagePerson" ADD CONSTRAINT "GalleryImagePerson_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "GalleryImage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GalleryImagePerson" ADD CONSTRAINT "GalleryImagePerson_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MovieEvent" ADD CONSTRAINT "MovieEvent_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionTimelineItem" ADD CONSTRAINT "ProductionTimelineItem_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;
