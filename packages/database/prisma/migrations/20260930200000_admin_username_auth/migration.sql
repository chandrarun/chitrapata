-- Admin login: username + password (no public signup)
ALTER TABLE "AdminUser" ADD COLUMN IF NOT EXISTS "username" TEXT;

UPDATE "AdminUser"
SET "username" = split_part("email", '@', 1)
WHERE "username" IS NULL OR "username" = '';

UPDATE "AdminUser"
SET "passwordHash" = 'pending'
WHERE "passwordHash" IS NULL;

ALTER TABLE "AdminUser" ALTER COLUMN "username" SET NOT NULL;
ALTER TABLE "AdminUser" ALTER COLUMN "passwordHash" SET NOT NULL;
ALTER TABLE "AdminUser" ALTER COLUMN "role" SET DEFAULT 'ADMIN';

CREATE UNIQUE INDEX IF NOT EXISTS "AdminUser_username_key" ON "AdminUser"("username");