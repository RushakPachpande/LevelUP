-- Collapse platform_admin / school_admin → admin; add avatar_url
CREATE TYPE "Role_new" AS ENUM ('admin');

ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "users" ALTER COLUMN "role" TYPE "Role_new" USING (
  CASE
    WHEN "role"::text IN ('platform_admin', 'school_admin', 'admin') THEN 'admin'::"Role_new"
    ELSE 'admin'::"Role_new"
  END
);

DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";

ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'admin'::"Role";

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_url" TEXT;
