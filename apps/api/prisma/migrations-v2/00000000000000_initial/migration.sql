-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "school_status" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "school_user_role" AS ENUM ('SCHOOL_ADMIN', 'PRINCIPAL', 'EXAM_OFFICER', 'TEACHER', 'BURSAR', 'PARENT');

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "platform_admin_role" AS ENUM ('SUPER_ADMIN', 'COMMERCIAL_SUPPORT', 'FINANCE_APPROVER');

-- CreateEnum
CREATE TYPE "period_kind" AS ENUM ('SEQUENCE', 'TERM', 'SEMESTER', 'ANNUAL', 'CUSTOM');

-- CreateEnum
CREATE TYPE "education_level" AS ENUM ('PRIMARY', 'SECONDARY');

-- CreateEnum
CREATE TYPE "curriculum_subsystem" AS ENUM ('ANGLOPHONE', 'FRANCOPHONE');

-- CreateEnum
CREATE TYPE "section_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "schools" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "town" VARCHAR(100) NOT NULL,
    "region" VARCHAR(100) NOT NULL,
    "division" VARCHAR(100) NOT NULL,
    "status" "school_status" NOT NULL DEFAULT 'PENDING',
    "listed_publicly" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMPTZ(3),
    "verified_by_id" UUID,
    "verification_note" VARCHAR(500),
    "logo_asset_id" UUID,
    "cover_asset_id" UUID,
    "academic_setup_review_required" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "schools_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_users" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "normalized_email" VARCHAR(254) NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "school_user_role" NOT NULL,
    "status" "user_status" NOT NULL DEFAULT 'ACTIVE',
    "must_reset_password" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "school_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_admins" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "avatar_url" VARCHAR(500),
    "role" "platform_admin_role" NOT NULL,
    "mfa_required" BOOLEAN NOT NULL DEFAULT true,
    "mfa_secret_encrypted" VARCHAR(512),
    "mfa_recovery_code_hashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_sessions" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "school_user_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_sessions" (
    "id" UUID NOT NULL,
    "platform_admin_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_admin_invites" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "role" "platform_admin_role" NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_admin_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "school_admin_invites" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "full_name" VARCHAR(160) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "invited_by_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "school_admin_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_resets" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "school_user_id" UUID NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sections" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "education_level" "education_level" NOT NULL,
    "subsystem" "curriculum_subsystem" NOT NULL,
    "state" "section_status" NOT NULL DEFAULT 'ACTIVE',
    "default_document_language" VARCHAR(2) NOT NULL DEFAULT 'en',
    "configuration_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "periods" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "parent_id" UUID,
    "name" VARCHAR(80) NOT NULL,
    "kind" "period_kind" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "starts_on" DATE,
    "ends_on" DATE,

    CONSTRAINT "periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "actor_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "target_type" VARCHAR(80) NOT NULL,
    "target_id" UUID,
    "reason" VARCHAR(500),
    "metadata" JSONB,
    "request_id" VARCHAR(80) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_audit_events" (
    "id" UUID NOT NULL,
    "platform_admin_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "target_type" VARCHAR(80) NOT NULL,
    "target_id" VARCHAR(120),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "schools_code_key" ON "schools"("code");

-- CreateIndex
CREATE UNIQUE INDEX "schools_slug_key" ON "schools"("slug");

-- CreateIndex
CREATE INDEX "schools_listed_publicly_town_name_idx" ON "schools"("listed_publicly", "town", "name");

-- CreateIndex
CREATE INDEX "school_users_school_id_role_status_idx" ON "school_users"("school_id", "role", "status");

-- CreateIndex
CREATE UNIQUE INDEX "school_users_school_id_normalized_email_key" ON "school_users"("school_id", "normalized_email");

-- CreateIndex
CREATE UNIQUE INDEX "school_users_school_id_id_key" ON "school_users"("school_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "platform_admins_email_key" ON "platform_admins"("email");

-- CreateIndex
CREATE INDEX "school_sessions_school_id_school_user_id_revoked_at_idx" ON "school_sessions"("school_id", "school_user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "school_sessions_expires_at_idx" ON "school_sessions"("expires_at");

-- CreateIndex
CREATE INDEX "platform_sessions_platform_admin_id_revoked_at_expires_at_idx" ON "platform_sessions"("platform_admin_id", "revoked_at", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "platform_admin_invites_token_hash_key" ON "platform_admin_invites"("token_hash");

-- CreateIndex
CREATE INDEX "platform_admin_invites_email_created_at_idx" ON "platform_admin_invites"("email", "created_at");

-- CreateIndex
CREATE INDEX "platform_admin_invites_expires_at_accepted_at_revoked_at_idx" ON "platform_admin_invites"("expires_at", "accepted_at", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "school_admin_invites_token_hash_key" ON "school_admin_invites"("token_hash");

-- CreateIndex
CREATE INDEX "school_admin_invites_school_id_email_created_at_idx" ON "school_admin_invites"("school_id", "email", "created_at");

-- CreateIndex
CREATE INDEX "school_admin_invites_expires_at_accepted_at_revoked_at_idx" ON "school_admin_invites"("expires_at", "accepted_at", "revoked_at");

-- CreateIndex
CREATE INDEX "password_resets_school_id_school_user_id_created_at_idx" ON "password_resets"("school_id", "school_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_school_id_name_key" ON "academic_years"("school_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_school_id_id_key" ON "academic_years"("school_id", "id");

-- CreateIndex
CREATE INDEX "sections_school_id_state_education_level_idx" ON "sections"("school_id", "state", "education_level");

-- CreateIndex
CREATE UNIQUE INDEX "sections_school_id_name_key" ON "sections"("school_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "sections_school_id_id_key" ON "sections"("school_id", "id");

-- CreateIndex
CREATE INDEX "periods_school_id_academic_year_id_parent_id_position_idx" ON "periods"("school_id", "academic_year_id", "parent_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "periods_school_id_academic_year_id_section_id_name_key" ON "periods"("school_id", "academic_year_id", "section_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "periods_school_id_academic_year_id_section_id_id_key" ON "periods"("school_id", "academic_year_id", "section_id", "id");

-- CreateIndex
CREATE INDEX "audit_events_school_id_created_at_idx" ON "audit_events"("school_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_school_id_target_type_target_id_idx" ON "audit_events"("school_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "platform_audit_events_platform_admin_id_created_at_idx" ON "platform_audit_events"("platform_admin_id", "created_at");

-- CreateIndex
CREATE INDEX "platform_audit_events_created_at_idx" ON "platform_audit_events"("created_at");

-- CreateIndex
CREATE INDEX "platform_audit_events_target_type_target_id_idx" ON "platform_audit_events"("target_type", "target_id");

-- AddForeignKey
ALTER TABLE "schools" ADD CONSTRAINT "schools_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "platform_admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_users" ADD CONSTRAINT "school_users_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_sessions" ADD CONSTRAINT "school_sessions_school_id_school_user_id_fkey" FOREIGN KEY ("school_id", "school_user_id") REFERENCES "school_users"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_sessions" ADD CONSTRAINT "platform_sessions_platform_admin_id_fkey" FOREIGN KEY ("platform_admin_id") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_admin_invites" ADD CONSTRAINT "platform_admin_invites_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "platform_admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_admin_invites" ADD CONSTRAINT "school_admin_invites_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "school_admin_invites" ADD CONSTRAINT "school_admin_invites_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "platform_admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_school_id_school_user_id_fkey" FOREIGN KEY ("school_id", "school_user_id") REFERENCES "school_users"("school_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sections" ADD CONSTRAINT "sections_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periods" ADD CONSTRAINT "periods_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periods" ADD CONSTRAINT "periods_school_id_academic_year_id_fkey" FOREIGN KEY ("school_id", "academic_year_id") REFERENCES "academic_years"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periods" ADD CONSTRAINT "periods_school_id_section_id_fkey" FOREIGN KEY ("school_id", "section_id") REFERENCES "sections"("school_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "periods" ADD CONSTRAINT "periods_school_id_academic_year_id_section_id_parent_id_fkey" FOREIGN KEY ("school_id", "academic_year_id", "section_id", "parent_id") REFERENCES "periods"("school_id", "academic_year_id", "section_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_audit_events" ADD CONSTRAINT "platform_audit_events_platform_admin_id_fkey" FOREIGN KEY ("platform_admin_id") REFERENCES "platform_admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain checks not expressible in the Prisma schema.
ALTER TABLE "academic_years"
  ADD CONSTRAINT "academic_years_valid_date_range" CHECK ("starts_on" < "ends_on");
ALTER TABLE "periods"
  ADD CONSTRAINT "periods_valid_date_range" CHECK ("starts_on" IS NULL OR "ends_on" IS NULL OR "starts_on" < "ends_on");
ALTER TABLE "password_resets"
  ADD CONSTRAINT "password_resets_attempts_in_range" CHECK ("attempts" BETWEEN 0 AND 5);

-- Schools retain active-directory reads; writes require tenant or active platform context.
ALTER TABLE "schools" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "schools" FORCE ROW LEVEL SECURITY;
CREATE POLICY "school_active_directory_read" ON "schools" FOR SELECT
  USING ("status" = 'ACTIVE' OR "id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY "school_scoped_write" ON "schools" FOR ALL
  USING ("id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
CREATE POLICY "school_active_platform_admin_access" ON "schools" FOR ALL
  USING (EXISTS (
    SELECT 1 FROM "platform_admins"
    WHERE "id"::text = current_setting('app.platform_admin_id', true) AND "active"
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM "platform_admins"
    WHERE "id"::text = current_setting('app.platform_admin_id', true) AND "active"
  ));

-- School-scoped rows are isolated even for the table owner.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'school_users', 'school_sessions', 'school_admin_invites', 'password_resets',
    'academic_years', 'sections', 'periods', 'audit_events'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING (school_id::text = current_setting(''app.tenant_id'', true)) WITH CHECK (school_id::text = current_setting(''app.tenant_id'', true))',
      table_name || '_school_scope', table_name
    );
  END LOOP;
END $$;
