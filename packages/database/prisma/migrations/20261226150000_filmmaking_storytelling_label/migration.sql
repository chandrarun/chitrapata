-- Rename the "Story Idea" filmmaking department to "Storytelling".
UPDATE "FilmmakingDepartment"
SET "nameEn" = 'Storytelling',
    "slug" = 'storytelling',
    "updatedAt" = NOW()
WHERE "code" = 'STORY_IDEA'
  AND NOT EXISTS (SELECT 1 FROM "FilmmakingDepartment" WHERE "slug" = 'storytelling');
