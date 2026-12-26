-- AlterEnum
ALTER TYPE "VideoPlatform" ADD VALUE IF NOT EXISTS 'UPLOAD';

-- AlterTable
ALTER TABLE "FilmmakingVideo" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "FilmmakingVideo_sortOrder_idx" ON "FilmmakingVideo"("sortOrder");

-- Starting departments (admin-managed from here on)
UPDATE "FilmmakingDepartment"
SET "nameEn" = 'Screenplay',
    "slug" = 'screenplay',
    "descriptionEn" = 'Structure, scenes, characters and dialogue: turning a story into a screenplay.',
    "updatedAt" = NOW()
WHERE "code" = 'SCRIPT_WRITING';

UPDATE "FilmmakingDepartment"
SET "nameEn" = 'Music',
    "slug" = 'music',
    "descriptionEn" = 'Film scoring, songs, themes and music for picture.',
    "updatedAt" = NOW()
WHERE "code" = 'MUSIC_COMPOSITION';

INSERT INTO "FilmmakingDepartment" ("id", "code", "slug", "nameEn", "descriptionEn", "displayOrder", "isActive", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::text, 'STORY_IDEA', 'story-idea', 'Story Idea', 'Finding ideas, developing a premise and shaping a story worth telling.', 1, true, NOW(), NOW()),
  (gen_random_uuid()::text, 'PRODUCTION', 'production', 'Production', 'Budgeting, scheduling, locations and running a film from start to release.', 5, true, NOW(), NOW()),
  (gen_random_uuid()::text, 'EDITING', 'editing', 'Editing', 'Cutting for story, rhythm and pace, from rough cut to final edit.', 6, true, NOW(), NOW()),
  (gen_random_uuid()::text, 'COLOR_GRADING', 'color-grading', 'Color Grading', 'Colour correction and grading to set the look and mood of a film.', 7, true, NOW(), NOW()),
  (gen_random_uuid()::text, 'VFX', 'vfx', 'VFX', 'Visual effects, compositing and CGI for film.', 8, true, NOW(), NOW())
ON CONFLICT ("code") DO NOTHING;

UPDATE "FilmmakingDepartment"
SET "displayOrder" = CASE "code"
      WHEN 'STORY_IDEA' THEN 1
      WHEN 'SCRIPT_WRITING' THEN 2
      WHEN 'CINEMATOGRAPHY' THEN 3
      WHEN 'MUSIC_COMPOSITION' THEN 4
      WHEN 'PRODUCTION' THEN 5
      WHEN 'EDITING' THEN 6
      WHEN 'COLOR_GRADING' THEN 7
      WHEN 'VFX' THEN 8
      WHEN 'DIRECTION' THEN 9
    END,
    "isActive" = true,
    "updatedAt" = NOW()
WHERE "code" IN ('STORY_IDEA', 'SCRIPT_WRITING', 'CINEMATOGRAPHY', 'MUSIC_COMPOSITION', 'PRODUCTION', 'EDITING', 'COLOR_GRADING', 'VFX', 'DIRECTION');

-- Keep today's public order: number videos within each department by the old "recommended" ranking
WITH ranked AS (
  SELECT v."id",
         ROW_NUMBER() OVER (
           PARTITION BY d."departmentId"
           ORDER BY v."relevanceScore" DESC NULLS LAST,
                    v."qualityScore" DESC NULLS LAST,
                    v."publishedAt" DESC NULLS LAST,
                    v."createdAt" DESC
         ) AS rn
  FROM "FilmmakingVideo" v
  LEFT JOIN "FilmmakingVideoDepartment" d ON d."videoId" = v."id"
)
UPDATE "FilmmakingVideo" v
SET "sortOrder" = ranked.rn
FROM ranked
WHERE ranked."id" = v."id";
