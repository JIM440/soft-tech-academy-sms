CREATE TYPE "StudentLifecycleStatus" AS ENUM ('ACTIVE', 'ARCHIVED', 'GRADUATED');
ALTER TABLE "Student" ADD COLUMN "lifecycleStatus" "StudentLifecycleStatus" NOT NULL DEFAULT 'ACTIVE';