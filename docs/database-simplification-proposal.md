# SoftTech Academy database simplification proposal

**Status: Implementation in progress — database Slice 1.** The Phase 1 review outcome below records the original read-only assessment. Slice 1 schema/client/migration artifacts are built and validated in parallel with the current runtime; database replay remains gated on credentials and confirmation of the isolated target. No database has been connected to or reset.

The later **Decision revision** section is authoritative wherever an earlier tentative note or slice differs.

## Decisions recorded

- No school is using production data; current records are demo data.
- Academic years are school-wide. Periods belong to a section.
- Start with a clean schema. There is no legacy data backfill or production data migration.
- Use a new empty local `softtech_sms_v2` target for the V2 migration. Keep existing local `softtech_sms` and remote `neondb` untouched. Connect only after credentials are rotated. Sync pending drafts before the later versioned cache cutover. Never use `prisma db push --accept-data-loss`.
- Keep Quote separate from SchoolLead; each lead has several quotes and every quote belongs to a lead.
- Keep PlatformAuditLog separate from AuditLog. Keep PlatformAdminInvite, SchoolAdminInvite and PasswordReset separate.
- Use FinanceSnapshot because platform finance records are calculations, not bank settlements.
- Remove the website CMS; developers maintain public content in source control. Move recovery drill records and evidence to an operational runbook.
- Grading uses one school-wide AcademicYear policy; the later grading revision specifies scale, letter ranges, lock and snapshot rules and supersedes earlier competency notes.
- Unpaid students and guardians cannot see results or report cards; staff can. Fee status changes record who changed it, when, and an optional note.
- Promotion and repeat placement may target any section. TRANSFER means moved to another school; LEFT means left for another reason. Both update student status and create no new enrollment. GuardianAccess is a school-user-to-student login link.
- Academic years have non-overlapping dates. Current year is derived from today's date only to choose a default; persisted records reference an explicit academicYearId.
- A student has one active enrollment per year and can change classroom mid-year without losing marks.

## Recommendation

Adopt the requested natural names and explicit plural `snake_case` database mappings. Keep the domain boundaries that protect school isolation, result approval, offline idempotency, and history. Reduce tables where two concepts share lifecycle and ownership, but do not merge unlike security principals or unlike financial events just to hit 39. The 39-table target is a useful target, not a reason to weaken foreign keys or RLS.

Joballa is a useful naming and workflow reference: its schema consistently maps Prisma names to database names, and its job/application/engagement/payment records reflect real lifecycle steps. It is not a structural template for a school system. It also has duplicated auth concepts and its Dockerfile runs `prisma db push --accept-data-loss` despite a start script using `prisma migrate deploy`; that deployment pattern must not be copied.

## Current design findings

- SoftTech has 52 Prisma models and 36 migration directories. The schema uses PascalCase physical table names and camelCase columns without explicit `@@map`/`@map` mappings.
- The current schema has strong tenant-scoped composite relations, restrictive deletion in academic history, an RLS policy based on `app.tenant_id`, approved result snapshots, and a sync operation ledger. Keep these properties.
- Sections were added after the initial academic schema. The `academic_sections` migration adds nullable `sectionId`, partial unique indexes for legacy null rows, and `AcademicSectionBackfillReview`; `academic-sections.controller.ts` exposes the review and resolution workflow. Clean initial schema can make `sectionId` required where used and remove this workflow.
- Current `AcademicYear` is section-scoped in the schema and academic setup controller. Change it to school-wide; keep `AcademicPeriod` section-scoped and point it to a school-wide year. Enforce non-overlapping school-year date ranges. Use `[startsOn, endsOn)` semantics; derive the current year only as a default and allow a gap to mean no current year.
- Current `SchoolClass` has no year relation. Its class teacher is attached to the class record, and `SubjectOffering` carries teacher/coefficient/maxMark. A year-bound `Classroom` plus year-bound `ClassSubject` naturally preserves these histories.
- `Enrollment` currently has a direct academicYearId and a classId, but its class relation is not constrained to that same year. A single `[schoolId, studentId, academicYearId]` key expresses one enrollment per student/year. Keep enrollment stable across mid-year classroom changes and add append-only `EnrollmentPlacement` rows with effective dates, actor and optional reason. Close the old placement and open the new one transactionally; marks remain attached to enrollment and record their placement/class context.
- `Mark` references `Assessment` and `Enrollment` independently. There is no database constraint that proves they refer to the same classroom. Add classroomId to the relation key or another composite-key arrangement so the database proves the match.
- `Assessment` has period and offering references, but no same-section/year/class invariant across all three. Model the required keys so assessment period section and year match its classroom; enforce in the database, not only in request validation.
- Existing platform tables include several scalar IDs without relations: `PlatformQuote.offerRequestId`, `PlatformSubscription.tenantId/priceVersionId`, `PlatformPaymentApproval.tenantId/subscriptionId`, `PlatformRefundApproval.paymentId/tenantId`, and `PlatformSupportGrant.tenantId` are candidates for real FKs. Audit all IDs, distinguishing entity references from intentionally historical actor IDs.
- Current fees are a payment ledger, not a status flag. `FeePayment` stores amount, payer, method, reference, status, recorder, reversal actor/time/reason. Replacing it with enrollment `feeStatus` and `feeStatusAt` intentionally discards those details. The fees controller, export, API tests, and school/mobile UI depend on the ledger today. This is a product behavior change, not a rename.
- Current institution export covers many school records and private file bytes, but has a 20 MB archive limit and does not include all platform-owned school records such as agreements/onboarding. Define a complete school departure export, including files and audit history, before relying on it as a recovery guarantee.
- Current class council preview reads an approved snapshot, but uses `promotionEligible ?? false`, which makes missing average indistinguishable from below-cutoff and suggests repeat. It has no saved cutoff. Decisions currently include promote/repeat/transfer/graduate, but not left. Keep snapshot/version validation and history; add explicit no-average/left handling and persist the cutoff.
- RLS currently sets `app.tenant_id`. The new schema should use `app.school_id` (or a documented compatibility setting) and include every school-owned table. Platform-only records need explicit platform access rules, not accidental lack of tenant filters.
- Offline drafts and shared sync types use `tenantId` (`packages/offline-sync/src/index.ts` and mobile storage); web has its own school draft/cache paths. A clean reset must version and clear the relevant caches after approval, and sync operation IDs must remain idempotent across retries.

## Model-by-model disposition (all 52 current models)

| Current model | Proposal | Reason / code evidence |
|---|---|---|
| Tenant | Rename/merge → School | Core tenant root in schema; merge the 1:1 onboarding track lifecycle fields. |
| TenantMember | Rename → SchoolUser | School roles, auth, academic actor relations in schema and `auth.*`; keep school admin role explicit. |
| TeacherPasswordResetOtp | Rename → PasswordReset | Used by `teacher-password-reset.controller.ts`; dedicated table preserves school-user owner, expiry, one-time use and RLS. |
| AcademicSection | Rename → Section | Used throughout `academic-sections.controller.ts`, grading, comments, reports and council. Required parent scope. |
| GradingPolicy | Keep, redesign scope | One school-wide policy per academic year; scale and A–E ranges are frozen after the first mark. |
| AcademicComment | Rename → ResultComment | Section/language/grade comment catalogue used in reports. |
| ReportTemplate | Keep (map table) | Section/language report layout configuration; referenced by report preview. |
| ReportIssuance | Rename → ReportExport | Report issuance history; `reports.controller.ts` uses approved result snapshots and matching section templates. |
| SyncOperation | Keep (map table) | Idempotency ledger; `packages/offline-sync/src/index.ts` and sync API depend on stable operation IDs. |
| AcademicSectionBackfillReview | Remove | Exists only for nullable legacy section backfill; clean initial schema has required scope. Remove controller workflow and review-state enum too. |
| PlatformIdentity | Rename → PlatformAdmin | Platform authentication principal; keep distinct from school users. |
| PlatformAuthSession | Rename → PlatformAdminSession | Platform admin session lifecycle. |
| PlatformAuditEvent | Rename → PlatformAuditLog | Keep separate from school AuditLog for clear platform access and school RLS boundaries. |
| PlatformRecoveryDrill | Remove | Move drill records and evidence to an operational runbook. Remove platform controller/database dependencies. |
| PlatformWebsiteContent | Remove | Remove CMS endpoints; developers maintain public content in versioned source. |
| PlatformWebsiteContentRevision | Remove | Revision history/rollback moves to source control. |
| PlatformAgreementDocument | Rename → SchoolAgreement | Platform and school-workspace controllers use agreements and linked media assets. Keep versions/status. |
| PlatformOnboardingTrack | Merge → School | One-to-one school lifecycle fields; avoid a second row if onboarding stays school-owned. |
| PlatformCustomService | Merge → SchoolRequest, conditional | Platform service request has platform review/pricing lifecycle; preserve fields and distinguish its request kind from school-originated requests. |
| PlatformPriceVersion | Rename → PlanPrice | Versioned price catalog; preserve effective dates/status and subscription references. |
| PlatformRefundApproval | Merge → SubscriptionPayment, risky | Refund is a separate approval lifecycle from incoming payment. Merge only with typed direction and original-payment FK/checks; otherwise retain a separate refund model. |
| PlatformPartnershipAgreement | Rename → Partnership | Keep agreement lifecycle and partner identity. |
| PlatformExpense | Keep (map table) | Distinct platform expense lifecycle and audit trail. |
| PlatformFinanceSnapshot | Rename → FinanceSnapshot | Calculated platform reporting data, not a bank settlement. |
| PlatformDistribution | Rename → PartnerPayout | Keep partner payout state and references; distinguish approval from actual provider settlement. |
| PlatformOperatorInvite | Rename → PlatformAdminInvite | Keep platform invite ownership and lifecycle separate. |
| PlatformSchoolAdminInvite | Rename → SchoolAdminInvite | Keep school invite ownership and RLS separate. |
| PlatformQuote | Rename → Quote | Every quote requires a SchoolLead FK; one lead can own multiple quotes with independent lifecycle/history. |
| PlatformSubscription | Rename → Subscription | School subscription and billing lifecycle; add FKs to School and PlanPrice. |
| PlatformPaymentApproval | Merge → SubscriptionPayment, conditional | Incoming payment approval; retain reviewer, reference uniqueness and audit semantics. Do not merge into generic payment rows without direction/type constraints. |
| PlatformSupportGrant | Rename → SupportAccess | Keep expiry/revocation and scope; add School FK and explicit support access policy. |
| AuthSession | Rename → SchoolUserSession | School user login/refresh lifecycle; keep separate from platform admin session. |
| AcademicYear | Keep, redesign scope | School-wide; non-overlapping startsOn/endsOn. Derive current-year default from today, but persist explicit academicYearId on records. |
| SchoolClass | Rename/redesign → Classroom | Add required schoolId, sectionId and academicYearId; class teacher history belongs on year-specific classroom. |
| Student | Keep (map table) | Stable school-level learner identity; enrollment carries year/class history. |
| ParentStudentAccess | Rename → GuardianAccess | Login-to-student link; it does not imply a separate guardian profile. |
| Enrollment | Keep, redesign | One active student/year enrollment, stable through mid-year classroom changes; add placement history and fee status. Unique by school/student/year. |
| Subject | Keep, redesign scope | One school-wide subject catalogue; no sectionId; unique `[schoolId, code]`. |
| SubjectOffering | Rename → ClassSubject | Year-bound classroom assignment with subject, teacher and coefficient history. |
| AcademicPeriod | Rename → Period | Section-scoped period tied to a school-wide AcademicYear. |
| Assessment | Keep (map table), strengthen | Period/class/year/section consistency; remove assessmentMode and maxMark. Maximum derives only from the school-year GradingPolicy. |
| ResultRun | Rename → ResultSheet | Keep workflow status and source context; retain source period/class and approval rules. |
| ResultSnapshot | Rename → ResultVersion | Immutable approved versions; keep current/stale version semantics used by reports and council. |
| ClassCouncilSession | Rename → ClassCouncil | Persist cut-off, source approved result version, source/target year and actor. |
| ClassCouncilDecision | Rename → PromotionDecision | Preserve decisions/audit; promote or repeat to any same-school section; TRANSFER/LEFT update Student status and create no new enrollment. |
| Mark | Keep (map table), strengthen | Numeric score/status only; remove competencyCode. Enforce same classroom/placement as enrollment and assessment. |
| MediaAsset | Rename → StoredFile | Keep ownership, visibility, storage metadata and school-scoped references. |
| IntroductoryOfferRequest | Rename → SchoolLead | Lead owns a one-to-many Quote relation. |
| AuditEvent | Rename → AuditLog | School audit history; keep separate from PlatformAuditLog and preserve school RLS. |
| FeeAccount | Remove | Requested status moves to Enrollment; current account amount due/annual account data is discarded. |
| FeePayment | Remove | Discards amount, payer, method, reference, reversal history and payment timestamps. Confirm removal is intentional. |
| SchoolRequest | Merge → SchoolRequest | Keep as target name; merge custom service only if request type and platform review/price data remain well-defined. |

### Target-list risks and proposed adjustments (superseded where revised below)

1. **AuthToken (three token use cases):** invite and password-reset tokens have different owners, security rules and RLS scope. One table with polymorphic owner IDs cannot have normal FKs. Prefer three narrow tables, or use a shared token table only if ownership is represented by nullable typed FKs with a database check requiring exactly one owner and kind-compatible ownership. This may exceed 39 tables.
2. **SchoolLead (inquiry + quote):** quote can be absent, one-to-many, revised, approved or expired independently. If there is more than one quote per inquiry or standalone quote entry, embedding loses history. Prefer SchoolLead plus quote records unless inspection confirms a strict one-quote lifecycle.
3. **SubscriptionPayment (payment + refund approval):** separate event direction and original-payment reference are essential. A refund must never be indistinguishable from money received. A single event table is viable only with `kind`, required original payment for refunds, constraints, and preserved review transitions.
4. **AuditLog (school + platform):** a shared table must not expose platform audit rows through school RLS or school rows to platform-only endpoints unintentionally. Use explicit scope and policy/role tests; two tables may be safer and clearer.
5. **Settlement:** current `PlatformFinanceSnapshot` is a snapshot. `Settlement` implies cash/processor reconciliation; retain `FinanceSnapshot` unless real settlement execution is modeled.
6. **Removed fee ledger:** simple status cannot reproduce money received, payer, payment method/reference or reversals. Since demo data can be reset, there is no migration loss, but this is still deliberate product-data loss after the new system goes live. Keep fee state changes in AuditLog with actor/time/reason. The authoritative decision below denies result and report access to unpaid students and GuardianAccess users while staff retain access.
7. **Removed CMS/recovery/backfill:** CMS removal eliminates admin editing, revision/restore and published dynamic content; recovery drill removal eliminates stored drill evidence; backfill removal is safe for a new schema. Specify replacement/retirement for the first two.
8. **Guardian:** existing `ParentStudentAccess` links a school user account to student, it is not itself a guardian identity/profile. If guardian contacts need independent login or multiple guardians per student, a real Guardian entity plus access relation is needed.
9. **SchoolUser role:** preserve explicit school administrator role. Platform admin stays a separate principal and session. Avoid calling both simply “admin” in API/UI contracts.
10. **Dates and year selection:** year is explicit school-wide scope; section-specific period points to year and section. Never infer year/section from dates. `startsOn < endsOn` and year-name uniqueness should be database checked/scoped.
11. **Marks scale:** the authoritative Grading decision revision below resolves this: use one school-wide academic-year policy, numeric input, derived A–E grades where selected, and no competency fields or per-subject/per-assessment maximum.

## Proposed relationship design

```mermaid
erDiagram
  School ||--o{ SchoolUser : has
  School ||--o{ AcademicYear : defines
  School ||--o{ Section : configures
  School ||--o{ Student : enrolls
  School ||--o{ Subject : catalogs
  AcademicYear ||--o{ Classroom : contains
  Section ||--o{ Classroom : groups
  Classroom ||--o{ Enrollment : receives
  Student ||--o{ Enrollment : history
  Section ||--o{ Period : defines
  AcademicYear ||--o{ Period : contains
  Classroom ||--o{ ClassSubject : assigns
  Subject ||--o{ ClassSubject : teaches
  SchoolUser ||--o{ ClassSubject : teaches
  Period ||--o{ Assessment : schedules
  ClassSubject ||--o{ Assessment : assesses
  Enrollment ||--o{ Mark : receives
  Assessment ||--o{ Mark : scores
  Classroom ||--o{ ResultSheet : summarizes
  Period ||--o{ ResultSheet : closes
  ResultSheet ||--o{ ResultVersion : versions
  ClassCouncil ||--o{ PromotionDecision : records
  Student ||--o{ PromotionDecision : subject
  Enrollment ||--o{ PromotionDecision : source
  School ||--o{ AuditLog : records
  School ||--o{ SyncOperation : deduplicates
```

The key integrity shape is composite: school-owned records carry `schoolId`; relations use `(schoolId, id)` unique keys. Classroom carries `(schoolId, sectionId, academicYearId)`. Enrollment carries the same context and references that exact Classroom. ClassSubject, Assessment, Period, ResultSheet, Mark and council decisions use composite keys so cross-school, cross-section, cross-year and cross-class combinations fail at the database boundary. Store `sectionId` only where it is needed to constrain an invariant or provide a direct query scope; do not add it everywhere merely for convenience.

### Illustrative Prisma shape (not a ready-to-apply schema)

```prisma
model School {
  id        String   @id @default(uuid()) @db.Uuid
  slug      String   @unique
  name      String
  status    SchoolStatus
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  users     SchoolUser[]
  years     AcademicYear[]
  sections  Section[]
  students  Student[]

  @@map("schools")
}

model AcademicYear {
  id        String   @id @default(uuid()) @db.Uuid
  schoolId  String   @db.Uuid
  name      String
  startsOn  DateTime @db.Date
  endsOn    DateTime @db.Date
  active    Boolean  @default(false)
  school    School   @relation(fields: [schoolId], references: [id], onDelete: Restrict)
  classrooms Classroom[]

  @@unique([schoolId, name])
  @@unique([schoolId, id])
  @@map("academic_years")
}

model Classroom {
  id             String      @id @default(uuid()) @db.Uuid
  schoolId       String      @db.Uuid
  sectionId      String      @db.Uuid
  academicYearId String      @db.Uuid
  name           String
  classTeacherId String?     @db.Uuid
  school         School      @relation(fields: [schoolId], references: [id], onDelete: Restrict)
  year           AcademicYear @relation(fields: [schoolId, academicYearId], references: [schoolId, id], onDelete: Restrict)
  section        Section     @relation(fields: [schoolId, sectionId], references: [schoolId, id], onDelete: Restrict)

  @@unique([schoolId, academicYearId, sectionId, name])
  @@unique([schoolId, academicYearId, sectionId, id])
  @@map("classrooms")
}
```

This sketch leaves out required relation back-fields and composite keys for brevity; the implementation slice must validate the complete Prisma schema and generated SQL before any reset. Add database checks for date ordering, status/field consistency and exactly-one-owner token rules where applicable. RLS policies must cover all school-scoped tables and use a transaction-local school setting.

## Implementation slices (Slice 0 decisions accepted; database connection gate remains)

Each slice ends in a reviewable checkpoint. The future implementation should update API, admin web, school web, mobile, offline sync, generated clients, seeds, documentation and tests together where that slice changes a contract.

### Slice 0 — Decisions and reset boundary

- [x] Verify the baseline at 52 Prisma models and 36 migration directories; record current use of `app.tenant_id` for school RLS.
- [x] Inventory configured database names and locality without connecting or resetting: remote `neondb` and local `softtech_sms`. The remote environment is not identified as disposable from repository evidence.
- [x] Inventory offline stores: school web IndexedDB `academy-web-offline-v1` (`mark-drafts`, `offline-reads`) and tenant session localStorage; mobile encrypted SQLite `academy-local-encrypted-v1.db`, SecureStore key, mobile session, and protocol version 1. The older plaintext `academy-local.db` is a migration source and is deleted after encrypted-store migration.
- [x] Freeze the revised proposal decisions as implementation defaults under the user's instruction to proceed.
- [x] Set the only new database target to an empty local demo database named `softtech_sms_v2`; leave existing local `softtech_sms` and remote `neondb` untouched. No existing DB reset or backup is part of Slice 1.
- [x] Set offline cutover policy: sync pending mark drafts first and stop if any remain unsynced. Use protocol/cache version 2 and require sign-out/re-auth after cutover. Actual cache invalidation remains in Slice 8.
- **Gate (schema work): closed by the user's instruction to proceed. Gate (database connection/reset): open until credentials are rotated; only the new empty local target may be created, and existing database targets remain excluded.**

#### Slice 0 approval matrix

These defaults govern implementation under the user's instruction to proceed. Existing configured databases and offline stores remain unchanged until their later cutover steps.

| Decision | Proposed default | Slice 0 status |
|---|---|---|
| Academic-year dates | Non-overlapping half-open `[startsOn, endsOn)` ranges; no current year during a gap. | Accepted default |
| Placement and student lifecycle | Mid-year classroom moves close/open placements transactionally; old marks stay with their original placement. Lifecycle labels are `TRANSFERRED`, `LEFT`, and `GRADUATED`; none creates a next-year enrollment. | Accepted default |
| Promotion/repeat destination | Any classroom in the same school and destination year. | Accepted default |
| New enrollment and result access | New enrollment defaults to UNPAID; students and GuardianAccess users cannot read results/reports until paid, while staff retain access. | Accepted default |
| Deliberate product removals | Remove fee payment amounts/references/reversals, editable CMS/revisions, stored recovery-drill evidence, and competency marks as specified by the revised proposal. | Accepted default |
| Refund model | Keep a separate refund model unless a typed payment-event model can enforce direction, original-payment FK, review lifecycle, and audit semantics. | Accepted default |
| Initial database target | Create a new empty local demo database named `softtech_sms_v2`; leave both currently configured databases untouched. Connect only after credential rotation. | Accepted default |
| Offline cutover | Sync all pending mark drafts before invalidating web/mobile offline stores; stop cutover if any draft remains unsynced. Use version 2 and require sign-out/re-auth. | Accepted default |

### Slice 1 — New schema foundation and names

- [x] Add a parallel V2 Prisma schema with natural model names, explicit plural snake_case mappings, separate school/platform principals and sessions, three purpose-specific token tables, school-wide academic years and sections, periods, and both audit models.
- [x] Add same-school composite relations for school users, academic years, sections, and periods; add date-range checks and transaction-local `app.tenant_id` RLS policies to the generated empty-datamodel SQL migration.
- [x] Preserve current auth and audit semantics in the foundation: refresh-token hash and last-used session fields, password-reset code hash/attempt count, complete invite lifecycle and inviter/role/name, platform MFA/recovery fields, and audit target, reason, metadata, request ID, and timestamp fields.
- [x] Force RLS on school-scoped foundation tables so the tenant policy also applies to the table owner; retain active-directory reads for schools, scope school writes by tenant context, and permit School-row operations only in a transaction with an active PlatformAdmin context.
- [x] Keep AcademicYear school-wide and derive a default current year from its half-open date range; no persisted `active` flag can claim a year is current during a gap.
- [x] Preserve Section education level, curriculum subsystem, lifecycle, document language, and setup-review state; preserve ordered hierarchical Periods with parent relations constrained to the same school, year, and section.
- [x] Retain the current lookup/order index shapes for password-reset attempts and platform audit activity in the V2 schema.
- [x] Preserve the school public-directory index and constrain school verification attribution to a platform admin, clearing attribution if that admin is deleted.
- [x] Add V2 Prisma generation and a migration config that rejects non-local hosts and database names other than `softtech_sms_v2`.
- [x] Document hand-maintained PostgreSQL constraints/RLS and the required review after regenerating the V2 migration.
- [x] Add idempotent V2 bootstrap fixtures for one school admin and one platform super admin. Both seed and migration entry points require explicit V2 configuration and reject non-local hosts or any database name other than `softtech_sms_v2`.
- [x] Add an isolated Nest V2 persistence module with school-scoped, platform-admin-scoped, and serializable transaction helpers that set the RLS context, a `withNewSchool` helper that assigns context before school-row inserts, and `withTenant` compatibility aliases for existing call patterns. It is not registered in the active app module, so the existing runtime continues using its current client during the staged migration.
- [x] Inventory the active API persistence boundary and keep the V2 client isolated from the running app until its model coverage exists; this prevents startup from requiring V2 credentials and avoids switching incompatible generated model names.
- [ ] Migrate each application adapter to the V2 client alongside the owning model/API slice (Slices 2–10), preserving current API contracts, authorization, tenant scope, transactions, and audit behavior. Do not switch the whole API provider in Slice 1.
- [ ] Replay the migration into a verified new empty local `softtech_sms_v2` database and inspect RLS and cross-school constraint behavior. This stays blocked until credentials are rotated and the isolated target is confirmed. Do not connect to either existing database.
- V2 commands, from `apps/api`: `pnpm db:generate:v2`, `pnpm db:migrate:v2`, and `pnpm db:seed:v2`. Migration and seed require `DATABASE_URL_V2` targeting local `softtech_sms_v2`. Seeding additionally requires `SEED_V2=true`, `V2_SCHOOL_ID`, `V2_SCHOOL_CODE`, `V2_SCHOOL_SLUG`, `V2_SCHOOL_NAME`, `V2_SCHOOL_TOWN`, `V2_SCHOOL_REGION`, `V2_SCHOOL_DIVISION`, `V2_SCHOOL_ADMIN_EMAIL`, `V2_SCHOOL_ADMIN_NAME`, `V2_SCHOOL_ADMIN_PASSWORD`, `V2_PLATFORM_ADMIN_EMAIL`, `V2_PLATFORM_ADMIN_NAME`, and `V2_PLATFORM_ADMIN_PASSWORD`; passwords must be at least 12 characters. Values are supplied in the controlled local shell and must not be committed.
- **Checks:** Prisma validation/generation, empty DB migration replay, RLS isolation tests and constraints rejecting cross-school references.

### Latest completed work

- **Database Slice 1 — V2 client and adapter boundary verified:** confirmed the active API remains on `PrismaService`, the isolated V2 module is not imported by `AppModule`, and existing API services depend on current generated model types. Kept the application running against its current configured database and documented that adapter migration belongs with each model/API slice rather than a premature global provider swap. `pnpm db:generate:v2`, `pnpm exec prisma validate --schema prisma/schema.v2.prisma`, and `pnpm typecheck` passed in `apps/api`. No DB connection or schema mutation was performed.

### Slice 2 — Academic catalogue and yearly classrooms

- Implement Student, school-wide Subject, Classroom (year + section), ClassSubject and Enrollment (one per student/year), including class teacher and subject teacher/coefficient snapshots.
- Update academic setup, imports, school web filters/forms, admin views and mobile views to select explicit school-wide year and section-specific periods.
- Remove `AcademicSectionBackfillReview` routes, enums and test fixtures.
- **Checks:** duplicate student/year rejected; cross-section/year class assignment rejected; copied classrooms have new IDs and preserve prior-year assignments.

### Slice 3 — Assessment, marks and results

- Implement GradingPolicy, Assessment, Mark, ResultSheet, ResultVersion, ResultComment, ReportTemplate and ReportExport with explicit year/section/class constraints.
- Keep approved versions immutable and reports/council bound to an exact approved version.
- Use the numeric scales and derived A–E policy in the authoritative Grading decision revision below; remove competency marks and per-assessment maximum fields.
- **Checks:** assessment period matches its section and classroom year; mark enrollment and assessment share classroom; result snapshot approval/staleness and report export remain covered.

### Slice 4 — Class council and year-end rollover

- Add saved cut-off and source snapshot version to ClassCouncil. Pre-fill promote/repeat, graduate final class, and require explicit decision for no average.
- Add a `LEFT` decision or define student lifecycle handling; no next-year enrollment for transferred, left or graduated. Preserve historical enrollment; make confirmation atomic/idempotent.
- Define whether transfer can target another section and how the destination classroom/year are chosen.
- **Checks:** cutoff equality promotes; below cutoff repeats; missing average is flagged; overrides persist; repeat/promote creates one target enrollment only; transfer/left/graduate create none.

### Slice 5 — Fee status and access behavior

- Remove account/payment ledger from new schema only after replacing fee UI/API with `Enrollment.feeStatus` and `feeStatusAt` and audited status changes by bursar.
- Implement result withholding at every relevant school, guardian, report and mobile path. Specify if “results” means all marks/averages or only report publication.
- **Checks:** unpaid access blocked consistently, paid access allowed, status changes audited, tenant isolation retained. A clean reset means old demo payment details are discarded by explicit decision.

### Slice 6 — Platform business workflows

- Implement SchoolLead/quotes, PlanPrice, Subscription, typed SubscriptionPayment/refunds, SchoolAgreement, Partnership, Settlement or FinanceSnapshot, PartnerPayout, PlatformExpense, SupportAccess and SchoolRequest.
- Add missing FKs, unique provider/payment references, state transition checks and actor/audit linkage. Do not merge token/quote/payment concepts if constraints cannot express their lifecycle safely.
- **Checks:** platform admin versus school admin authorization; self-review rules; refund references a valid payment; subscription references valid School and PlanPrice; state transition and idempotency tests.

### Slice 7 — Files, audit, export and operational replacements

- Implement StoredFile, AuditLog and SyncOperation with deliberate platform/school RLS policies.
- Define complete school data export and validate file bytes, academic history, approved result versions, audit history and sync state are covered; include size/streaming behavior.
- Decide replacement for editable website CMS/revision history and recovery-drill evidence before removing those functions/tables.
- **Checks:** school export can be restored to a fresh isolated environment; cross-school export blocked; file authorization and sync replay idempotency pass.

### Slice 8 — App-wide cutover and clean reset

- Refactor NestJS services/controllers/DTOs, admin web, school web, mobile, offline-sync package, auth claims, cache keys, RLS setting, tests and docs to `schoolId` and new model names.
- Create clean databases from the new initial migration and reseed demo data. Reset approved development DBs and offline caches only after the explicit gate from Slice 0.
- Use `prisma migrate deploy` for deployed environments. Verify migration status, RLS, seed accounts and deployment health. Retire the old migration chain only after target environments are confirmed reset and reproducible.
- **Checks:** full API/domain/mobile test suites, generated client consistency, clean setup from scratch, offline replay after cache reset, and deployment smoke checks.

## Reset and rollback approach

Because all current data is demo data, this plan does not copy rows into the new schema. Before each approved reset, identify the exact database by environment and hostname, take a backup if needed for recovery, and verify it is not production. Keep the old schema/revision available until the new environment passes migration replay, seeds, RLS and application checks. Rollback is restoring the pre-reset demo DB or recreating it from the old migration revision; for app deployment, redeploy the previous app revision against its matching database. Never point an old application revision at a new incompatible schema. Reset mobile/web offline stores only with a versioned invalidation and sign-out/re-auth behavior.

## Earlier unresolved business questions (closed by the decision revision below)

1. Should “results withheld when unpaid” block every mark, average and report for a student, or only published report exports?
2. Can a school issue multiple quotes or revised quotes for one lead, and can a quote exist without a lead?
3. Should fee status changes record a reason as well as actor and timestamp? Is there any need for bursar notes or a payment reference despite removing amounts?
4. Does the product still need editable public website content and revision restore? If yes, where should the content and history live?
5. Should recovery drill results remain stored as platform operational evidence, or move to an external runbook/log system?
6. Should competency grading remain alongside numeric scores? The current Mark and grading policy code support it, while the target rules specify marks out of a maximum and no CA/exam split.
7. Can a promotion decision transfer a student to another section, or must the destination always be within the same section?
8. Is “left” a council-only outcome, or should it also update a student-wide lifecycle status? What should be the stored status label for a transferred student?
9. Does Guardian mean an adult contact/profile with independent login, or only the existing school-user-to-student access link?
10. Should platform finance data truly be called Settlement, or is it a calculated snapshot as the current model indicates?

## Evidence inspected

- `apps/api/prisma/schema.prisma`, all 52 current model declarations and relevant relations/unique constraints.
- `apps/api/prisma/migrations/20261226000100_init/migration.sql`, `20261230103000_academic_sections/migration.sql`, RLS additions, fee, council, result, platform and sync migrations (36 migration directories total).
- `apps/api/src/academic-sections.controller.ts`, `class-council.controller.ts`, `school-workspace.controller.ts`, `result-workflow.controller.ts`, `reports.controller.ts`, `institution-export.controller.ts`, `platform.controller.ts`, auth and teacher password reset controllers.
- School web council and academic setup screens, admin platform client, mobile workspace types and flows, `packages/offline-sync/src/index.ts`.
- API database/auth/report/fee/platform tests, mobile auth tests, and shared grade tests. Tests were inspected, not run, because this phase requested analysis/proposal only.
- Joballa `apps/backend/prisma/schema.prisma`, `Dockerfile` and `scripts/render-start.sh` for naming/workflow comparison only.

## Decision revision (supersedes earlier tentative recommendations above)

The following decisions are final for this proposal and override any earlier conditional language in the document:

| Concern | Revised proposal |
|---|---|
| Quote | Separate `Quote` table. `SchoolLead` has many quotes; `Quote.leadId` is required. |
| Audit | Separate school `AuditLog` and platform `PlatformAuditLog`, with separate access policy. |
| Invites and reset | Separate `PlatformAdminInvite`, `SchoolAdminInvite` and `PasswordReset`. No generic AuthToken table. |
| Finance | Use `FinanceSnapshot`; it is calculated reporting data, not a bank settlement. |
| CMS | Remove both CMS tables and admin editing/revision endpoints. Keep public content in developer-maintained, versioned source. |
| Recovery drills | Remove the database model/controller workflow; put operational drill records and evidence in the runbook. |
| Grading | Remove competency grading. Use one school-wide AcademicYear policy: numeric scale max 20/100 or letter ranges over numeric input /100; no per-subject or per-assessment maximum. |
| Unpaid results | API denies result and report-card access to students and GuardianAccess users while the enrollment is unpaid. Staff retain access. Enforce this in API authorization/query paths, not just by hiding UI. |
| Fee status | Enrollment stores status and timestamp; each change has actor and optional note, recorded in the school audit trail. |
| Guardian | Rename `ParentStudentAccess` to `GuardianAccess`; it remains a school-user login link to a student. |
| Council placement | PROMOTE and REPEAT may select any classroom/section in the same school for the next year. |
| Transfer and left | TRANSFER means moved to another school; LEFT means left for another reason. Both update Student lifecycle status and create no enrollment. GRADUATE also creates no next-year enrollment. |
| Mid-year class change | Keep one Enrollment per student/year. Add append-only `EnrollmentPlacement` records; transactionally close one placement and open the next. Marks retain their original placement/class context and are never moved or deleted. New marks refer to the current placement. |
| Academic-year dates | School-wide years use non-overlapping `[startsOn, endsOn)` intervals, with `startsOn < endsOn`. Derive the current year from today's date only when choosing a default; allow no match during a gap. Persist explicit academicYearId everywhere. |

The requested target count of 39 must be revised upward for the separate Quote, PlatformAuditLog, three token-purpose tables, and EnrollmentPlacement. A count target must not collapse ownership boundaries or erase class-placement history.

### Updated proposed relationship additions

```mermaid
erDiagram
  SchoolLead ||--o{ Quote : receives
  Student ||--o{ Enrollment : has_one_per_year
  Enrollment ||--|{ EnrollmentPlacement : placement_history
  Classroom ||--o{ EnrollmentPlacement : hosts
  EnrollmentPlacement ||--o{ Mark : context_for
  PlatformAdmin ||--o{ PlatformAuditLog : acts_in
  School ||--o{ AuditLog : records
```

For year non-overlap, use a PostgreSQL exclusion constraint over schoolId and a half-open date range if supported by the deployment extension set; otherwise add a database trigger plus a serializable create/update transaction. Also validate no more than one date range contains today for each school. For placements, enforce one open placement per enrollment and reject overlapping effective ranges. Store the assessment classroom and mark placement context so a historical mark remains linked to the classroom active on its date; the composite FK must prove the placement belongs to that enrollment and the assessment belongs to that classroom. Council destinations for PROMOTE/REPEAT must resolve to a Classroom in the selected destination year and same school, with any section allowed.

### Buildable slice gates (revised)

Every slice leaves the monorepo compiling and deployable against the new local V2 database after the database connection gate is cleared. Do not merge a slice with generated Prisma imports broken or a UI/client still calling a removed API shape. During the refactor, compatibility is handled in typed API adapters and DTOs at the boundary, not by leaving dead Prisma models in the schema indefinitely. Each slice updates schema, generated client, changed API services/controllers, web/admin/mobile/offline-sync consumers, and seeds where applicable. The active instruction for this implementation is to run relevant typechecks and `git diff --check`; do not add or run tests unless the user asks.

1. **Slice 0 — Decision and reset boundary:** confirm date interval `[startsOn, endsOn)`, exit/student status labels, mid-year placement behavior and named demo database/cache reset targets. Inspect URLs without resetting. Produce an approved reset inventory and disposable backup/restore path. No code changes.
2. **Slice 1 — Foundation and identities:** land clean initial schema for School, school/platform principals and sessions, three separate token-purpose tables, Section, school-wide AcademicYear, Period, both audit tables, RLS and snake_case mappings. Keep all current app contracts compiling through a temporary adapter module and seed the minimum auth/platform fixtures. Gate: blank DB migration + RLS isolation + complete workspace builds.
3. **Slice 2 — Academic and placement:** add Student, Subject, Classroom, Enrollment, EnrollmentPlacement, GuardianAccess and ClassSubject. Adapt APIs/apps and offline payloads in the same slice; include class-change transaction service. Gate: one enrollment/year, one active placement, no overlapping placement dates, prior marks still query through their original placement.
4. **Slice 3 — Assessment/results:** add GradingPolicy, Assessment, Mark, ResultSheet, ResultVersion, ResultComment, ReportTemplate and ReportExport. Use numeric scoring with the derived A–E policy; competency grading is removed. Enforce period/class/year/section and placement/class constraints. Gate: grade domain, approved snapshot immutability, stale-version rejection and report tests.
5. **Slice 4 — Council:** add saved cutoff and exact approved source version. Add explicit no-average decision requirement; promote/repeat destinations can be any section in the same school. TRANSFER/LEFT/GRADUATE update lifecycle with no new enrollment. Gate: atomic, idempotent council commit and all decision cases tested.
6. **Slice 5 — Fee status/access:** add enrollment fee state, status timestamp and optional audit note fields; replace fee APIs/UI in school web/mobile and enforce unpaid result/report denial for student/GuardianAccess while staff remain allowed. Gate: role matrix tests at API and UI state tests; no payment amount/ledger remains.
7. **Slice 6 — Platform business:** add SchoolLead + required-lead Quote, PlanPrice, Subscription, SubscriptionPayment, SchoolAgreement, Partnership, FinanceSnapshot, PartnerPayout, PlatformExpense, SupportAccess and SchoolRequest. Keep separate typed refund semantics inside SubscriptionPayment only where constraints are sound. Add missing FKs and platform audit records. Gate: platform role isolation, lifecycle/state checks and transaction reference integrity.
8. **Slice 7 — Files/sync/export and removals:** add StoredFile and finalize SyncOperation. Make school departure export restore all school-scoped academic, access, audit, report-version and file data. Remove CMS/recovery/backfill DB/controllers; move source content and recovery evidence to source control/runbook. Gate: clean restore into isolated DB, RLS tests, idempotent replay, public pages build.
9. **Slice 8 — clean cutover:** update any remaining clients, caches, auth claims and docs; generate the final initial migration; apply it only to named approved demo environments; seed demo data and reset only approved offline caches. Gate: full monorepo build/test, migration replay, RLS, demo sign-in, offline cache version invalidation and deployment smoke check. Roll back by restoring the matching old app+demo DB revision, never by pointing old code at the new schema.

### Resolved defaults (Slice 0)

The placement, lifecycle, enrollment/payment, academic-year, product-removal, refund, offline cutover, and database-target defaults in the Slice 0 approval matrix govern implementation. No existing database or offline cache is an approved reset target.

All earlier open questions asking whether to remove the CMS, retain recovery evidence, combine quotes/tokens/audits, allow unpaid parent access, or keep competency grading are closed by the decisions above.

## Phase 1 review outcome

The repository baseline matched the proposal's stated size at review time: 52 Prisma models and 36 migration directories. The Phase 1 review itself did not change application code, schema, migrations, or databases. Its illustrative snippets were not ready to apply; Slice 1 is now replacing them with a validated parallel schema, generated client, and initial migration artifact. Older fee-access and competency-grading notes were aligned with their authoritative revised decisions.

The original configured databases remain excluded: remote `neondb` and local `softtech_sms`. The new target is local `softtech_sms_v2`; migration and seed commands enforce that host/database boundary. Do not connect until credentials are rotated. Do not print or copy connection credentials into review notes.

The offline stores that a cutover affects are identifiable in code: the school web uses IndexedDB `academy-web-offline-v1` with `mark-drafts` and `offline-reads` stores, plus a tenant-scoped localStorage session; mobile uses encrypted SQLite `academy-local-encrypted-v1.db`, a SecureStore encryption key, and a separately stored session. The accepted cutover policy is to synchronize pending mark drafts, stop if any remain unsynced, then use protocol/cache version 2 and sign-out/re-auth in Slice 8.

No Slice 0 approval items remain open. The separate database connection gate remains open until credential rotation; this does not block offline schema and migration-artifact work.

## Grading decision revision (supersedes all earlier grading notes)

The user's latest grading decision replaces the earlier “keep competency grading” decision. Competency grading is removed completely: no `Mark.competencyCode`, no assessment mode enum/field, no competency levels in GradingPolicy, no competency choices in web/mobile, no competency logic in result calculation, reconciliation, export or offline drafts.

### Grading model

- `GradingPolicy` belongs to `(schoolId, academicYearId)` and applies to every classroom, subject and section in that school/year. Section remains responsible only for periods and report-card language/templates.
- Each year has one selected scale: `OUT_OF_20`, `OUT_OF_100`, or `LETTERS_A_E`. Policy is unique by school and year. Store scale and configured letter ranges as typed fields/child rows rather than unvalidated arbitrary JSON where practical.
- Teachers always enter a numeric mark. For OUT_OF_20, accepted range is 0–20; for OUT_OF_100, 0–100; for LETTERS_A_E, teacher input is 0–100 and the system calculates the letter from school-admin-defined ranges. Student marks remain numeric source values; letter is derived for displays/results.
- Remove `SubjectOffering.maxMark` and `Assessment.maxMark`. Assessment score maximum is determined only by the year policy: 20 for OUT_OF_20, 100 for OUT_OF_100 and 100 for LETTERS_A_E. A class/subject cannot override it.
- Letter ranges cover the full numeric interval [0,100] without gaps or overlaps, including decimals. Use decimal lower-inclusive, upper-exclusive intervals except the final interval, which includes 100. Validation sorts ranges by lower bound and requires first lower=0, each next lower exactly equals prior upper, strictly positive width, final upper=100, and exactly one row per grade A, B, C, D, E. Use fixed decimal precision (the proposal assumes two decimal places, matching current score storage) and test boundaries such as 79.99/80.00; do not use floating-point epsilon comparisons.
- The school admin may edit scale/ranges until the first Mark exists for that school/year. Once marks exist, lock the scale and ranges at the database/service boundary; no edits or deletion. Record a `lockedAt`/lock reason or derive immutable lock from marks plus enforce the race atomically in a serializable transaction. The visible UI must explain why edits are disabled.
- Numeric promotion cutoff is expressed on the selected numeric scale: 0–20 or 0–100. For LETTERS_A_E, the council chooses the minimum passing grade A–E; compare calculated overall grade by the configured range ordering. Save cutoff kind/value and a policy identity/version on ClassCouncil so the decision is reproducible.
- Every approved ResultVersion stores the complete effective scale/ranges and policy version used to compute it, alongside calculated numeric averages and displayed letter grades. Do not rely on the current mutable policy to interpret old approved results.

### Proposed Prisma grading shape (illustrative, not an implementation)

```prisma
enum GradingScale {
  OUT_OF_20
  OUT_OF_100
  LETTERS_A_E
}

enum LetterGrade {
  A
  B
  C
  D
  E
}

model GradingPolicy {
  id             String      @id @default(uuid()) @db.Uuid
  schoolId       String      @db.Uuid
  academicYearId String      @db.Uuid
  scale          GradingScale
  version        Int         @default(1)
  lockedAt       DateTime?
  createdById    String      @db.Uuid
  createdAt      DateTime    @default(now())
  ranges         GradeRange[]

  @@unique([schoolId, academicYearId])
  @@unique([schoolId, academicYearId, id])
  @@map("grading_policies")
}

model GradeRange {
  id             String      @id @default(uuid()) @db.Uuid
  schoolId       String      @db.Uuid
  academicYearId String      @db.Uuid
  policyId       String      @db.Uuid
  grade          LetterGrade
  minInclusive   Decimal     @db.Decimal(5, 2)
  policy         GradingPolicy @relation(fields: [schoolId, academicYearId, policyId], references: [schoolId, academicYearId, id], onDelete: Restrict)

  @@unique([policyId, grade])
  @@unique([policyId, minInclusive])
  @@map("grade_ranges")
}
```

The recommended representation is lower-bound-only. Require exactly one row per A, B, C, D, E; E starts at 0; lower bounds strictly increase in E, D, C, B, A order; A is implicitly capped at 100. Each band is `[its lower bound, next grade's lower bound)`, and A is `[A lower bound, 100]`. This guarantees complete coverage without a representable gap or overlap once those cross-row invariants are validated. A database trigger or a serializable service transaction must enforce exact row count, E=0, strict ordering, bounds 0–100 and two-decimal precision because Prisma and ordinary row checks cannot enforce all cross-row facts.

### Current-code conflicts to remove or redesign

- `schema.prisma`: `AssessmentMode` enum; `GradingPolicy.sectionId` and `assessmentMode`; `SubjectOffering.maxMark`; `Assessment.maxMark`; `Mark.competencyCode`; section relations/unique constraints on GradingPolicy. Move the policy scope to school/year and remove conflicting maxima/mode/competency fields.
- API academic setup: `academic-sections.controller.ts` currently creates section-scoped grading policies and accepts per-assessment maxMark. Replace with school-admin year-policy setup and reject policy mutation after any year mark exists. Assessment create/update must not accept a max mark.
- Result workflow/domain calculations: current policy config and shared grade code support competency levels/mixed mode, and result payloads include competency codes. Simplify to numeric scoring plus derived A–E grade, while retaining absent/exempt/missing status behavior. Weighted subject/overall calculations must normalize to the selected scale without changing policy scale semantics.
- Class council: current preview compares `promotionEligible` boolean from snapshot. Replace with comparison of the stored average on the policy scale against a council cutoff expressed on that same scale (or minimum A–E grade); snapshot and council policy identities must match.
- School web: academic setup currently exposes section grading setup and assessment max marks. Add per-school/year policy editor (school admin only), decimal-safe range validation and a locked state when marks exist. Remove per-section and per-assessment controls. Results, mastersheet, reconciliation and reports currently render competency codes and percentages; render numeric marks and calculated letter grades using snapshot policy.
- Mobile: roster types include assessmentMode, gradingPolicy competencyLevels and competencyCode; entry UI toggles numeric/competency values; offline mark drafts serialize competencyCode. Remove these fields and UI branches. Always accept numeric entry with max derived from policy; offline queue payload/version must carry enough policy identity to reject stale drafts after policy lock/cutover.
- Tests: remove mixed/competency cases and add scale-specific boundaries, range validation for decimal gaps/overlaps, lock-after-first-mark race cases, letter derivation, result snapshot policy immutability, cutoff semantics and no per-assessment max overrides.

### Revised grading slice placement and build gates

- **Slice 1 (foundation):** add GradingScale/LetterGrade and school/year GradingPolicy/GradeRange in the clean schema with policy validation service and DB uniqueness/FKs. It builds with seed policies for each demo school/year. No mark API is switched until the next slice; a short-lived typed adapter can translate the existing read contract from the seed policy.
- **Slice 2 (academic):** remove section policy and maxMark fields from SubjectOffering/Assessment; add policy-aware numeric bounds validation in API and web/mobile setup. Remove assessment max inputs. Typecheck all consumers in same slice.
- **Slice 3 (marks/results):** remove competencyCode and AssessmentMode across Prisma, API DTOs, domain-shared grade calculations, web/mobile forms, offline drafts, exports and tests. All mark values are numeric; A–E is derived. Implement serializable policy lock on first mark and test concurrent first-mark/policy-edit behavior. Approved ResultVersion serializes scale, exact ranges, policy id/version and calculated outputs.
- **Slice 4 (council):** replace boolean promotionEligible threshold with a cutoff value in the policy scale; for LETTERS_A_E accept minimum passing grade. Council stores cutoff representation and the exact policy/snapshot version used. Validate snapshot policy matches the source school/year policy.
- **Slice 5 and later:** fee result gating applies to the numeric/letter result contract; export/report/mobile result displays use immutable snapshot scale/ranges. Final full-build gate must ensure no `competencyCode`, `assessmentMode`, `competencyLevels`, offering maxMark or assessment maxMark remain in live contracts/schema.

### Additional grading tests required at implementation time

- OUT_OF_20 accepts 0 and 20 and rejects negative, >20 and excess precision; OUT_OF_100 accepts 0 and 100 and rejects out-of-range values.
- LETTERS_A_E accepts only numeric 0–100 input and maps boundaries exactly once. For a threshold at 80.00, 79.99 maps below and 80.00 maps to the next band.
- Reject missing/duplicate grade bands, nonpositive ranges, uncovered 0 or 100, gaps, overlaps, reversed ranges and decimal thresholds with unsupported precision.
- Reject scale/range edits and deletes after first mark, including a concurrent transaction race; allow them before marks.
- Existing approved snapshots continue showing their embedded policy/ranges after later year setup changes (even though marked policy is normally locked); reconciliation compares captured numeric score and derived grade correctly.
- Council cutoff uses numeric scale values for numeric policies and grade ordering for letter policies; equality behavior is explicit and tested (average at cutoff passes).
- Cross-section classes in the same school/year resolve the same policy; another academic year resolves its own policy.
