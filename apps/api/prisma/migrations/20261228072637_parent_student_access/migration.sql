-- AlterEnum
ALTER TYPE "MemberRole" ADD VALUE 'PARENT';

-- AlterTable
ALTER TABLE "AcademicPeriod" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "AcademicYear" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Assessment" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "AuditEvent" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "AuthSession" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Enrollment" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "IntroductoryOfferRequest" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Mark" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "MediaAsset" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "PlatformIdentity" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "ResultRun" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "ResultSnapshot" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "SchoolClass" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Student" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Subject" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "SubjectOffering" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Tenant" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "TenantMember" ALTER COLUMN "id" DROP DEFAULT;

-- CreateTable
CREATE TABLE "ParentStudentAccess" (
    "id" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParentStudentAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ParentStudentAccess_tenantId_memberId_active_idx" ON "ParentStudentAccess"("tenantId", "memberId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ParentStudentAccess_tenantId_memberId_studentId_key" ON "ParentStudentAccess"("tenantId", "memberId", "studentId");

-- RenameForeignKey
ALTER TABLE "AcademicPeriod" RENAME CONSTRAINT "AcademicPeriod_parent_fkey" TO "AcademicPeriod_tenantId_parentId_fkey";

-- RenameForeignKey
ALTER TABLE "AcademicPeriod" RENAME CONSTRAINT "AcademicPeriod_year_fkey" TO "AcademicPeriod_tenantId_academicYearId_fkey";

-- RenameForeignKey
ALTER TABLE "Assessment" RENAME CONSTRAINT "Assessment_offering_fkey" TO "Assessment_tenantId_offeringId_fkey";

-- RenameForeignKey
ALTER TABLE "Assessment" RENAME CONSTRAINT "Assessment_period_fkey" TO "Assessment_tenantId_periodId_fkey";

-- RenameForeignKey
ALTER TABLE "AuthSession" RENAME CONSTRAINT "AuthSession_member_fkey" TO "AuthSession_tenantId_memberId_fkey";

-- RenameForeignKey
ALTER TABLE "Enrollment" RENAME CONSTRAINT "Enrollment_class_fkey" TO "Enrollment_tenantId_classId_fkey";

-- RenameForeignKey
ALTER TABLE "Enrollment" RENAME CONSTRAINT "Enrollment_student_fkey" TO "Enrollment_tenantId_studentId_fkey";

-- RenameForeignKey
ALTER TABLE "Enrollment" RENAME CONSTRAINT "Enrollment_year_fkey" TO "Enrollment_tenantId_academicYearId_fkey";

-- RenameForeignKey
ALTER TABLE "Mark" RENAME CONSTRAINT "Mark_assessment_fkey" TO "Mark_tenantId_assessmentId_fkey";

-- RenameForeignKey
ALTER TABLE "Mark" RENAME CONSTRAINT "Mark_enrollment_fkey" TO "Mark_tenantId_enrollmentId_fkey";

-- RenameForeignKey
ALTER TABLE "ResultRun" RENAME CONSTRAINT "ResultRun_class_fkey" TO "ResultRun_tenantId_classId_fkey";

-- RenameForeignKey
ALTER TABLE "ResultRun" RENAME CONSTRAINT "ResultRun_period_fkey" TO "ResultRun_tenantId_periodId_fkey";

-- RenameForeignKey
ALTER TABLE "ResultSnapshot" RENAME CONSTRAINT "ResultSnapshot_run_fkey" TO "ResultSnapshot_tenantId_resultRunId_fkey";

-- RenameForeignKey
ALTER TABLE "SubjectOffering" RENAME CONSTRAINT "SubjectOffering_class_fkey" TO "SubjectOffering_tenantId_classId_fkey";

-- RenameForeignKey
ALTER TABLE "SubjectOffering" RENAME CONSTRAINT "SubjectOffering_subject_fkey" TO "SubjectOffering_tenantId_subjectId_fkey";

-- RenameForeignKey
ALTER TABLE "SubjectOffering" RENAME CONSTRAINT "SubjectOffering_teacher_fkey" TO "SubjectOffering_tenantId_teacherId_fkey";

-- AddForeignKey
ALTER TABLE "ParentStudentAccess" ADD CONSTRAINT "ParentStudentAccess_tenantId_memberId_fkey" FOREIGN KEY ("tenantId", "memberId") REFERENCES "TenantMember"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParentStudentAccess" ADD CONSTRAINT "ParentStudentAccess_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "Student"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
