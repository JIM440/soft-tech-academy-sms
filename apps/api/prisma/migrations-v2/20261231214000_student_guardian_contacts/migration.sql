DROP TABLE IF EXISTS "guardian_access";

ALTER TABLE "students"
  ADD COLUMN "guardian_name" VARCHAR(160),
  ADD COLUMN "guardian_relationship" VARCHAR(80),
  ADD COLUMN "guardian_phone" VARCHAR(40),
  ADD COLUMN "guardian_email" VARCHAR(254);

ALTER TABLE "school_users" ALTER COLUMN "role" TYPE TEXT;
CREATE TYPE "school_user_role_next" AS ENUM ('SCHOOL_ADMIN', 'PRINCIPAL', 'EXAM_OFFICER', 'TEACHER', 'BURSAR');
ALTER TABLE "school_users" ALTER COLUMN "role" TYPE "school_user_role_next" USING ("role"::"school_user_role_next");
DROP TYPE "school_user_role";
ALTER TYPE "school_user_role_next" RENAME TO "school_user_role";
