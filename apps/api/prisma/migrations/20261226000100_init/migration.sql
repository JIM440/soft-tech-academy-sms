CREATE TYPE "TenantStatus" AS ENUM ('PENDING','ACTIVE','SUSPENDED','ARCHIVED');
CREATE TYPE "MemberRole" AS ENUM ('SCHOOL_ADMIN','PRINCIPAL','EXAM_OFFICER','TEACHER','BURSAR');
CREATE TYPE "RecordStatus" AS ENUM ('ACTIVE','INACTIVE');
CREATE TYPE "PeriodKind" AS ENUM ('SEQUENCE','TERM','SEMESTER','ANNUAL','CUSTOM');
CREATE TYPE "ResultRunStatus" AS ENUM ('DRAFT','SUBMITTED','APPROVED','PUBLISHED','REOPENED');
CREATE TYPE "MarkStatus" AS ENUM ('SCORED','ABSENT','EXEMPT','MISSING');
CREATE TYPE "MediaVisibility" AS ENUM ('PRIVATE','AUTHENTICATED','PUBLIC_APPROVED');
CREATE TYPE "OfferRequestStatus" AS ENUM ('NEW','CONTACTED','QUALIFIED','DECLINED','CONVERTED');

CREATE TABLE "Tenant" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "code" VARCHAR(32) NOT NULL, "slug" VARCHAR(80) NOT NULL,
  "name" VARCHAR(180) NOT NULL, "town" VARCHAR(100) NOT NULL, "region" VARCHAR(100) NOT NULL, "division" VARCHAR(100) NOT NULL,
  "status" "TenantStatus" NOT NULL DEFAULT 'PENDING', "listedPublicly" BOOLEAN NOT NULL DEFAULT false,
  "logoAssetId" UUID, "coverAssetId" UUID, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Tenant_code_key" ON "Tenant"("code");
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");
CREATE INDEX "Tenant_listedPublicly_town_name_idx" ON "Tenant"("listedPublicly","town","name");

CREATE TABLE "TenantMember" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "email" VARCHAR(254) NOT NULL,
  "normalizedEmail" VARCHAR(254) NOT NULL, "fullName" VARCHAR(160) NOT NULL, "passwordHash" VARCHAR(255) NOT NULL,
  "role" "MemberRole" NOT NULL, "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE', "mustResetPassword" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TenantMember_pkey" PRIMARY KEY ("id"), CONSTRAINT "TenantMember_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TenantMember_tenantId_normalizedEmail_key" ON "TenantMember"("tenantId","normalizedEmail");
CREATE UNIQUE INDEX "TenantMember_tenantId_id_key" ON "TenantMember"("tenantId","id");
CREATE INDEX "TenantMember_tenantId_role_status_idx" ON "TenantMember"("tenantId","role","status");

CREATE TABLE "PlatformIdentity" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "email" VARCHAR(254) NOT NULL, "passwordHash" VARCHAR(255) NOT NULL,
  "fullName" VARCHAR(160) NOT NULL, "mfaRequired" BOOLEAN NOT NULL DEFAULT true, "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "PlatformIdentity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlatformIdentity_email_key" ON "PlatformIdentity"("email");

CREATE TABLE "AuthSession" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "memberId" UUID NOT NULL,
  "refreshTokenHash" VARCHAR(255) NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL, "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id"), CONSTRAINT "AuthSession_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "AuthSession_member_fkey" FOREIGN KEY ("tenantId","memberId") REFERENCES "TenantMember"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "AuthSession_tenantId_memberId_revokedAt_idx" ON "AuthSession"("tenantId","memberId","revokedAt");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");

CREATE TABLE "AcademicYear" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "name" VARCHAR(32) NOT NULL,
  "startsOn" DATE NOT NULL, "endsOn" DATE NOT NULL, "active" BOOLEAN NOT NULL DEFAULT false, "completedAt" TIMESTAMP(3), "version" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id"), CONSTRAINT "AcademicYear_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AcademicYear_tenantId_name_key" ON "AcademicYear"("tenantId","name");
CREATE UNIQUE INDEX "AcademicYear_tenantId_id_key" ON "AcademicYear"("tenantId","id");

CREATE TABLE "SchoolClass" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "name" VARCHAR(80) NOT NULL,
  "level" VARCHAR(32) NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true, "position" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "SchoolClass_pkey" PRIMARY KEY ("id"), CONSTRAINT "SchoolClass_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SchoolClass_tenantId_name_key" ON "SchoolClass"("tenantId","name");
CREATE UNIQUE INDEX "SchoolClass_tenantId_id_key" ON "SchoolClass"("tenantId","id");

CREATE TABLE "Student" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "matricule" VARCHAR(50) NOT NULL,
  "givenName" VARCHAR(100) NOT NULL, "familyName" VARCHAR(100) NOT NULL, "gender" VARCHAR(20), "portraitAssetId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Student_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Student_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Student_tenantId_matricule_key" ON "Student"("tenantId","matricule");
CREATE UNIQUE INDEX "Student_tenantId_id_key" ON "Student"("tenantId","id");
CREATE INDEX "Student_tenantId_familyName_givenName_idx" ON "Student"("tenantId","familyName","givenName");

CREATE TABLE "Enrollment" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "studentId" UUID NOT NULL,
  "academicYearId" UUID NOT NULL, "classId" UUID NOT NULL, "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE', "version" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id"), CONSTRAINT "Enrollment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Enrollment_student_fkey" FOREIGN KEY ("tenantId","studentId") REFERENCES "Student"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Enrollment_year_fkey" FOREIGN KEY ("tenantId","academicYearId") REFERENCES "AcademicYear"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Enrollment_class_fkey" FOREIGN KEY ("tenantId","classId") REFERENCES "SchoolClass"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Enrollment_tenantId_studentId_academicYearId_key" ON "Enrollment"("tenantId","studentId","academicYearId");
CREATE UNIQUE INDEX "Enrollment_tenantId_id_key" ON "Enrollment"("tenantId","id");
CREATE INDEX "Enrollment_tenantId_classId_academicYearId_status_idx" ON "Enrollment"("tenantId","classId","academicYearId","status");

CREATE TABLE "Subject" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "code" VARCHAR(32) NOT NULL, "name" VARCHAR(120) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true, CONSTRAINT "Subject_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Subject_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Subject_tenantId_code_key" ON "Subject"("tenantId","code");
CREATE UNIQUE INDEX "Subject_tenantId_id_key" ON "Subject"("tenantId","id");

CREATE TABLE "SubjectOffering" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "classId" UUID NOT NULL, "subjectId" UUID NOT NULL,
  "teacherId" UUID, "coefficient" DECIMAL(6,2) NOT NULL, "maxMark" DECIMAL(7,2) NOT NULL DEFAULT 20, "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "SubjectOffering_pkey" PRIMARY KEY ("id"), CONSTRAINT "SubjectOffering_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SubjectOffering_class_fkey" FOREIGN KEY ("tenantId","classId") REFERENCES "SchoolClass"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SubjectOffering_subject_fkey" FOREIGN KEY ("tenantId","subjectId") REFERENCES "Subject"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SubjectOffering_teacher_fkey" FOREIGN KEY ("tenantId","teacherId") REFERENCES "TenantMember"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SubjectOffering_coefficient_check" CHECK ("coefficient" > 0), CONSTRAINT "SubjectOffering_maxMark_check" CHECK ("maxMark" > 0)
);
CREATE UNIQUE INDEX "SubjectOffering_tenantId_classId_subjectId_key" ON "SubjectOffering"("tenantId","classId","subjectId");
CREATE UNIQUE INDEX "SubjectOffering_tenantId_id_key" ON "SubjectOffering"("tenantId","id");

CREATE TABLE "AcademicPeriod" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "academicYearId" UUID NOT NULL, "parentId" UUID,
  "name" VARCHAR(80) NOT NULL, "kind" "PeriodKind" NOT NULL, "position" INTEGER NOT NULL DEFAULT 0, "startsOn" DATE, "endsOn" DATE,
  CONSTRAINT "AcademicPeriod_pkey" PRIMARY KEY ("id"), CONSTRAINT "AcademicPeriod_tenantId_id_key" UNIQUE ("tenantId","id"),
  CONSTRAINT "AcademicPeriod_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "AcademicPeriod_year_fkey" FOREIGN KEY ("tenantId","academicYearId") REFERENCES "AcademicYear"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "AcademicPeriod_parent_fkey" FOREIGN KEY ("tenantId","parentId") REFERENCES "AcademicPeriod"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "AcademicPeriod_tenantId_academicYearId_parentId_position_idx" ON "AcademicPeriod"("tenantId","academicYearId","parentId","position");

CREATE TABLE "Assessment" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "periodId" UUID NOT NULL, "offeringId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL, "maxMark" DECIMAL(7,2) NOT NULL, "weight" DECIMAL(7,3) NOT NULL DEFAULT 1, "position" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id"), CONSTRAINT "Assessment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Assessment_period_fkey" FOREIGN KEY ("tenantId","periodId") REFERENCES "AcademicPeriod"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Assessment_offering_fkey" FOREIGN KEY ("tenantId","offeringId") REFERENCES "SubjectOffering"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Assessment_maxMark_check" CHECK ("maxMark" > 0), CONSTRAINT "Assessment_weight_check" CHECK ("weight" > 0)
);
CREATE UNIQUE INDEX "Assessment_tenantId_id_key" ON "Assessment"("tenantId","id");
CREATE INDEX "Assessment_tenantId_periodId_offeringId_idx" ON "Assessment"("tenantId","periodId","offeringId");

CREATE TABLE "ResultRun" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "periodId" UUID NOT NULL, "classId" UUID NOT NULL,
  "status" "ResultRunStatus" NOT NULL DEFAULT 'DRAFT', "version" INTEGER NOT NULL DEFAULT 1, "submittedAt" TIMESTAMP(3), "approvedAt" TIMESTAMP(3),
  "approvedBy" UUID, "reopenedAt" TIMESTAMP(3), "reopenReason" VARCHAR(500),
  CONSTRAINT "ResultRun_pkey" PRIMARY KEY ("id"), CONSTRAINT "ResultRun_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ResultRun_period_fkey" FOREIGN KEY ("tenantId","periodId") REFERENCES "AcademicPeriod"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ResultRun_class_fkey" FOREIGN KEY ("tenantId","classId") REFERENCES "SchoolClass"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ResultRun_tenantId_periodId_classId_key" ON "ResultRun"("tenantId","periodId","classId");
CREATE UNIQUE INDEX "ResultRun_tenantId_id_key" ON "ResultRun"("tenantId","id");

CREATE TABLE "ResultSnapshot" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "resultRunId" UUID NOT NULL, "version" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "createdBy" UUID NOT NULL, "payload" JSONB NOT NULL,
  CONSTRAINT "ResultSnapshot_pkey" PRIMARY KEY ("id"), CONSTRAINT "ResultSnapshot_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ResultSnapshot_run_fkey" FOREIGN KEY ("tenantId","resultRunId") REFERENCES "ResultRun"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ResultSnapshot_tenantId_resultRunId_version_key" ON "ResultSnapshot"("tenantId","resultRunId","version");
CREATE UNIQUE INDEX "ResultSnapshot_tenantId_id_key" ON "ResultSnapshot"("tenantId","id");

CREATE TABLE "Mark" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "assessmentId" UUID NOT NULL, "enrollmentId" UUID NOT NULL,
  "score" DECIMAL(7,2), "status" "MarkStatus" NOT NULL DEFAULT 'MISSING', "version" INTEGER NOT NULL DEFAULT 0, "updatedBy" UUID NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Mark_pkey" PRIMARY KEY ("id"), CONSTRAINT "Mark_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Mark_assessment_fkey" FOREIGN KEY ("tenantId","assessmentId") REFERENCES "Assessment"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Mark_enrollment_fkey" FOREIGN KEY ("tenantId","enrollmentId") REFERENCES "Enrollment"("tenantId","id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Mark_score_nonnegative_check" CHECK ("score" IS NULL OR "score" >= 0),
  CONSTRAINT "Mark_status_score_check" CHECK (("status" = 'SCORED' AND "score" IS NOT NULL) OR ("status" <> 'SCORED' AND "score" IS NULL))
);
CREATE UNIQUE INDEX "Mark_tenantId_assessmentId_enrollmentId_key" ON "Mark"("tenantId","assessmentId","enrollmentId");
CREATE INDEX "Mark_tenantId_enrollmentId_idx" ON "Mark"("tenantId","enrollmentId");

CREATE TABLE "MediaAsset" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "cloudinaryPublicId" VARCHAR(255) NOT NULL,
  "resourceType" VARCHAR(24) NOT NULL, "mimeType" VARCHAR(120) NOT NULL, "bytes" BIGINT NOT NULL, "checksum" VARCHAR(128) NOT NULL,
  "visibility" "MediaVisibility" NOT NULL DEFAULT 'PRIVATE', "purpose" VARCHAR(48) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id"), CONSTRAINT "MediaAsset_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MediaAsset_tenantId_id_key" ON "MediaAsset"("tenantId","id");
CREATE UNIQUE INDEX "MediaAsset_cloudinaryPublicId_key" ON "MediaAsset"("cloudinaryPublicId");

CREATE TABLE "IntroductoryOfferRequest" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "institutionName" VARCHAR(160) NOT NULL, "contactName" VARCHAR(120) NOT NULL,
  "email" VARCHAR(254) NOT NULL, "phone" VARCHAR(30) NOT NULL, "town" VARCHAR(100) NOT NULL,
  "studentCountBand" VARCHAR(24) NOT NULL, "locale" VARCHAR(2) NOT NULL, "status" "OfferRequestStatus" NOT NULL DEFAULT 'NEW',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "IntroductoryOfferRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "IntroductoryOfferRequest_status_createdAt_idx" ON "IntroductoryOfferRequest"("status","createdAt");

CREATE TABLE "AuditEvent" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenantId" UUID NOT NULL, "actorId" UUID, "action" VARCHAR(100) NOT NULL,
  "targetType" VARCHAR(80) NOT NULL, "targetId" UUID, "reason" VARCHAR(500), "metadata" JSONB, "requestId" VARCHAR(80) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuditEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "AuditEvent_tenantId_createdAt_idx" ON "AuditEvent"("tenantId","createdAt");
CREATE INDEX "AuditEvent_tenantId_targetType_targetId_idx" ON "AuditEvent"("tenantId","targetType","targetId");

-- Database tenant guard. The runtime role must not have BYPASSRLS; FORCE applies policies to table owners too.
ALTER TABLE "Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Tenant" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_active_directory_read" ON "Tenant" FOR SELECT USING ("status" = 'ACTIVE' OR "id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY "tenant_scoped_write" ON "Tenant" FOR ALL USING ("id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK ("id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

DO $$
DECLARE table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['TenantMember','AuthSession','AcademicYear','SchoolClass','Student','Enrollment','Subject','SubjectOffering','AcademicPeriod','Assessment','ResultRun','ResultSnapshot','Mark','MediaAsset','AuditEvent'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING ("tenantId" = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK ("tenantId" = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', table_name);
  END LOOP;
END $$;

-- Serializes mark saves against approval. Any submitted, approved, or published run is read-only.
CREATE FUNCTION enforce_mark_editable_result_run() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tenant_uuid UUID; assessment_uuid UUID; enrollment_uuid UUID; assessment_max NUMERIC; period_uuid UUID; offering_class UUID; enrollment_class UUID; run_status "ResultRunStatus";
BEGIN
  IF TG_OP = 'DELETE' THEN tenant_uuid := OLD."tenantId"; assessment_uuid := OLD."assessmentId"; enrollment_uuid := OLD."enrollmentId";
  ELSE tenant_uuid := NEW."tenantId"; assessment_uuid := NEW."assessmentId"; enrollment_uuid := NEW."enrollmentId"; END IF;
  SELECT a."periodId", a."maxMark", o."classId" INTO period_uuid, assessment_max, offering_class
    FROM "Assessment" a JOIN "SubjectOffering" o ON o."tenantId"=a."tenantId" AND o."id"=a."offeringId"
    WHERE a."tenantId"=tenant_uuid AND a."id"=assessment_uuid;
  SELECT e."classId" INTO enrollment_class FROM "Enrollment" e WHERE e."tenantId"=tenant_uuid AND e."id"=enrollment_uuid;
  IF period_uuid IS NULL OR enrollment_class IS NULL OR offering_class <> enrollment_class THEN RAISE EXCEPTION 'mark assessment is not assigned to this class enrollment' USING ERRCODE='23514'; END IF;
  IF TG_OP <> 'DELETE' AND NEW."score" IS NOT NULL AND NEW."score" > assessment_max THEN RAISE EXCEPTION 'mark exceeds assessment maximum' USING ERRCODE='23514'; END IF;
  SELECT r."status" INTO run_status FROM "ResultRun" r WHERE r."tenantId"=tenant_uuid AND r."periodId"=period_uuid AND r."classId"=offering_class FOR SHARE;
  IF run_status IS NOT NULL AND run_status NOT IN ('DRAFT','REOPENED') THEN RAISE EXCEPTION 'result run is locked' USING ERRCODE='55000'; END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Mark_edit_lock" BEFORE INSERT OR UPDATE OR DELETE ON "Mark" FOR EACH ROW EXECUTE FUNCTION enforce_mark_editable_result_run();

CREATE FUNCTION prevent_result_snapshot_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'result snapshots are immutable' USING ERRCODE='55000'; END $$;
CREATE TRIGGER "ResultSnapshot_immutable" BEFORE UPDATE OR DELETE ON "ResultSnapshot" FOR EACH ROW EXECUTE FUNCTION prevent_result_snapshot_mutation();
