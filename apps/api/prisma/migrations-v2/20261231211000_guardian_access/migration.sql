ALTER TYPE "student_lifecycle_status" ADD VALUE 'TRANSFERRED';
ALTER TYPE "student_lifecycle_status" ADD VALUE 'LEFT';

CREATE TABLE "guardian_access" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "school_user_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "results_eligible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "guardian_access_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "guardian_access_school_id_school_user_id_student_id_key" ON "guardian_access"("school_id", "school_user_id", "student_id");
CREATE INDEX "guardian_access_school_id_school_user_id_active_idx" ON "guardian_access"("school_id", "school_user_id", "active");
CREATE INDEX "guardian_access_school_id_student_id_active_idx" ON "guardian_access"("school_id", "student_id", "active");
ALTER TABLE "guardian_access" ADD CONSTRAINT "guardian_access_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "guardian_access" ADD CONSTRAINT "guardian_access_school_id_school_user_id_fkey" FOREIGN KEY ("school_id", "school_user_id") REFERENCES "school_users"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guardian_access" ADD CONSTRAINT "guardian_access_school_id_student_id_fkey" FOREIGN KEY ("school_id", "student_id") REFERENCES "students"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guardian_access" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "guardian_access" FORCE ROW LEVEL SECURITY;
CREATE POLICY "guardian_access_school_scope" ON "guardian_access" USING ("school_id"::text = current_setting('app.tenant_id', true)) WITH CHECK ("school_id"::text = current_setting('app.tenant_id', true));
