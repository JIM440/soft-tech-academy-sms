# SoftTech Academy database simplification proposal

**Status: Implementation in progress — database Slice 2 and post-reset application cutover.** The user selected the delete-all path for remote `neondb`. Its public schema was cleared and the three V2 migrations were replayed successfully. Legacy table data was deleted; local `softtech_sms` was not changed. Active application adapters still need to move from legacy Prisma models to V2.

The later **Decision revision** section is authoritative wherever an earlier tentative note or slice differs.

## Decisions recorded

- No school is using production data; current records are demo data.
- Academic years are school-wide. Periods belong to a section.
- Start with a clean schema. There is no legacy data backfill or production data migration.
- Initial target was a new empty local `softtech_sms_v2`. The latest user revision superseded the earlier no-drop boundary and selected full deletion rather than data seeding. Remote `neondb` has been reset to V2; no legacy demo rows remain. Do not reset local `softtech_sms`. Sync pending drafts before the later versioned cache cutover. Never use `prisma db push --accept-data-loss`.
- A quote is a price/service proposal created by platform staff after an inquiry and sent by email or WhatsApp. The public inquiry form collects the lead's contact details, not quote/pricing inputs. Keep separate Quote records with a one-to-many SchoolLead relationship.
- Keep PlatformAuditLog separate from AuditLog. Keep PlatformAdminInvite, SchoolAdminInvite and PasswordReset separate.
- Use FinanceSnapshot because platform finance records are calculations, not bank settlements.
- Remove the website CMS; developers maintain public content in source control. Keep recovery drill records and evidence as platform operational data.
- Grading uses one school-wide AcademicYear policy and numeric marks without CA/exam splits or competency grading.
- Unpaid restrictions apply only to published results. Enrollment fee state is UNPAID, PARTIAL, or PAID with an outstanding balance.
- Promotion and repeat placement may target any classroom/section in the same school and destination year. TRANSFERRED_OUT means the student left this school; LEFT and GRADUATED create no next-year enrollment. Guardian name, relationship, phone, and email are optional Student contact fields; they create no login.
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
| ParentStudentAccess | Remove login relation; map to Student fields | Optional guardian name, relationship, phone, and email on Student. No separate guardian login. |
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
6. **Removed fee ledger:** simple status cannot reproduce money received, payer, payment method/reference or reversals. Since demo data can be reset, there is no migration loss, but this is still deliberate product-data loss after the new system goes live. Keep fee state changes in AuditLog with actor/time/reason. The authoritative decision below denies published result/report access to unpaid students; staff retain access.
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
- [x] Set the initial V2 target to an empty local demo database named `softtech_sms_v2`; the later user instruction authorizes the full remote `neondb` reset after a verified backup, with demo data retained for seed conversion. Local `softtech_sms` remains excluded.
- [x] Set offline cutover policy: sync pending mark drafts first and stop if any remain unsynced. Use protocol/cache version 2 and require sign-out/re-auth after cutover. Actual cache invalidation remains in Slice 8.
- **Gate (schema work): closed by the user's instruction to proceed. Remote reset: completed under the user's explicit delete-all instruction; the legacy API now requires V2 adapter work before runtime use.**

#### Slice 0 approval matrix

These defaults govern implementation under the user's instruction to proceed. Existing configured databases and offline stores remain unchanged until their later cutover steps.

| Decision | Proposed default | Slice 0 status |
|---|---|---|
| Academic-year dates | Non-overlapping half-open `[startsOn, endsOn)` ranges; no current year during a gap. | Accepted default |
| Placement and student lifecycle | Mid-year classroom moves close/open placements transactionally; old marks stay with their original placement. A student who leaves for another school is `TRANSFERRED_OUT`; `LEFT` and `GRADUATED` also create no next-year enrollment. | Revised by latest user answer |
| Promotion/repeat destination | Any classroom in the same school and destination year, including transitions between Primary and Secondary sections. | Confirmed by user |
| New enrollment and result access | Enrollment tracks `UNPAID`, `PARTIAL`, or `PAID` plus outstanding balance. Unpaid students and guardian-related users are restricted only from published results. | Revised by latest user answers |
| Deliberate product removals | Remove payment ledger amounts/references/reversals, editable CMS/revisions, and competency marks. Keep recovery-drill results and evidence as platform operational records. | Revised by latest user answers |
| Refund model | Keep a separate refund model unless a typed payment-event model can enforce direction, original-payment FK, review lifecycle, and audit semantics. | Accepted default |
| Initial database target | Start with local `softtech_sms_v2`; latest user instruction authorizes an additive V2 migration on configured remote `neondb`, while keeping legacy tables and local `softtech_sms` untouched. | Revised by latest user instruction |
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
- Adapter migration is owned by each model/API slice (Slices 2–10), preserving current API contracts, authorization, tenant scope, transactions, and audit behavior. It is not a Slice 1 exit criterion; do not switch the whole API provider before model coverage exists.
- [x] Inspect migration status and apply the V2 foundation migration to the user-authorized remote `neondb` target without dropping or renaming legacy tables.
- [x] Verify that all nine foundation school tables have RLS enabled and forced, all eleven expected policies exist, and the period/session composite foreign keys are present in PostgreSQL metadata. No write-based isolation tests were run.
- V2 commands, from `apps/api`: `pnpm db:generate:v2`, `pnpm db:migrate:v2`, and `pnpm db:seed:v2`. Local migration and seed use `DATABASE_URL_V2` targeting local `softtech_sms_v2`. The remote migration is a one-command opt-in: set `V2_MIGRATE_REMOTE=true` for `pnpm db:migrate:v2`; the V2 config then accepts only the configured Neon `neondb` host/database. Seeding remains restricted to local `softtech_sms_v2` and additionally requires `SEED_V2=true`, `V2_SCHOOL_ID`, `V2_SCHOOL_CODE`, `V2_SCHOOL_SLUG`, `V2_SCHOOL_NAME`, `V2_SCHOOL_TOWN`, `V2_SCHOOL_REGION`, `V2_SCHOOL_DIVISION`, `V2_SCHOOL_ADMIN_EMAIL`, `V2_SCHOOL_ADMIN_NAME`, `V2_SCHOOL_ADMIN_PASSWORD`, `V2_PLATFORM_ADMIN_EMAIL`, `V2_PLATFORM_ADMIN_NAME`, and `V2_PLATFORM_ADMIN_PASSWORD`; passwords must be at least 12 characters. Values are supplied in the controlled local shell and must not be committed.
- **Checks:** Prisma validation/generation, empty DB migration replay, RLS isolation tests and constraints rejecting cross-school references.

### Latest completed work

- **Cross-platform successful-action sound:** added a quiet two-tone confirmation sound after successful TanStack Query mutations and direct auth/recovery submissions in the school web panel, platform admin panel and mobile app. Mobile sign-out now uses a mutation so its session revoke gets the same success feedback. The web recovery flow lets the sound finish before full-page redirects. Successful form submissions and create/update/delete/task mutations sound; failed operations remain silent. Web playback uses local WAV assets; mobile uses the SDK-matched Expo Audio player. API, school, admin and mobile typechecks and `git diff --check` pass.
- **Database Slice 1 — V2 client and adapter boundary verified:** confirmed the active API remains on `PrismaService`, the isolated V2 module is not imported by `AppModule`, and existing API services depend on current generated model types. Kept the application running against its current configured database and documented that adapter migration belongs with each model/API slice rather than a premature global provider swap. `pnpm db:generate:v2`, `pnpm exec prisma validate --schema prisma/schema.v2.prisma`, and `pnpm typecheck` passed in `apps/api`. No DB connection or schema mutation was performed.
- **Database Slice 1 — foundation migration applied:** applied `00000000000000_initial` to the user-authorized remote `neondb` target with the explicit `V2_MIGRATE_REMOTE=true` opt-in. Confirmed the migration row finished successfully, nine school tables have RLS enabled and forced, eleven policies exist, and period/session composite foreign keys are present. Legacy tables remain in place. No write-based tests were run.
- **Database Slice 2 — academic catalogue schema and migrations:** added Student, school-wide Subject, year/section-bound Classroom, ClassSubject, one-per-year Enrollment, and EnrollmentPlacement to the isolated V2 schema. Added same-school/year/class composite FKs, enrollment uniqueness, positive coefficient checks, non-overlapping academic-year and placement ranges, and forced RLS. Applied additive catalogue, placement, class-subject and lifecycle migrations to the authorized remote V2 target. PostgreSQL metadata confirmed table policies and exclusion/check constraints. API/app adapter work remains, so Slice 2 is still in progress.
- **Grading revision applied to Slice 2:** removed the per-ClassSubject maximum mark from the V2 schema per the later authoritative grading decision. Applied `20261231212000_class_subject_remove_max_mark` to drop the column and its check from remote `neondb`; PostgreSQL metadata confirmed the migration finished, `class_subjects.coefficient` remains, `max_mark` is absent, and the positive-coefficient check remains. The API generated client was refreshed and typechecks.
- **Database Slice 2 — classroom change transaction service:** added an isolated V2 service that checks active enrollment and same-year classroom scope, closes the prior placement, writes the new placement, increments enrollment version and records an audit event in a serializable school-scoped transaction. It is not wired into the active legacy API while staged V2 model coverage remains incomplete.
- **Database Slice 2 — academic catalogue service adapter:** added V2 school-scoped student list/create/update operations plus year, classroom and subject creation and classroom listing. Student creation atomically writes the student, one-per-year enrollment, initial placement and audit record; role-sensitive custom-field visibility and existing list response fields are represented. These operations typecheck but are not wired to active routes yet; the route guard and subscription entitlement check still depend on removed legacy models.
- **Database Slice 2 — catalogue setup and class-subject assignment:** added school-scoped section/year/subject lookup methods, class-subject listing and creation, and teacher assignment. Assignment creation validates classroom/year, subject and active teacher scope, then records the change with its audit event in the same serializable transaction.
- **Database Slice 2 — V2 student import adapter:** added dry-run validation and atomic import for up to the existing caller-provided row set. It checks case-insensitive matricule uniqueness and same-school section/year/class scope, then creates each student, enrollment and initial placement together and writes the existing aggregate import audit event. Route cutover remains gated on V2 authentication and entitlement checks.
- **Database Slice 2 — classroom teacher assignment:** added a serializable V2 operation to assign or clear an active same-school teacher and audit both the previous and new assignment.
- **Database Slice 2 — section setup operations:** added V2 section creation with duplicate-name conflict mapping and audit metadata, plus audited configuration review. Both use school-scoped serializable transactions and preserve the existing response fields.
- **Database Slice 2 — school-wide years and section periods:** added an audited V2 period creation operation that validates an active section and a school-wide academic year before writing the section-scoped period. Period uniqueness conflicts map to an explicit API conflict.
- **Database Slice 2 — student archive and graduation:** added a serializable lifecycle operation that closes open placements, completes or withdraws active enrollments, updates the student lifecycle status, and records the existing action audit event without creating another enrollment.
- **Database Slice 2 — staged V2 school authentication service:** added V2 school sign-in, refresh-token rotation, session revocation and current-user lookup using School, SchoolUser and SchoolSession. It preserves school-token claims, response fields, Argon2 refresh hashing, account status/version checks and the web-only platform-account response. The service is exported from the isolated V2 module but is not wired into active routes; subscription coverage still depends on the later platform billing model slice.
- **Database Slice 2 — V2 session guard:** added an isolated access-token guard that reloads session, school and user state from V2, rejecting revoked/expired sessions, inactive accounts/schools and changed user versions. It preserves the signed principal email claim, handles authentication only and does not replace the subscription coverage gate.
- **Database Slice 2 — V2 teacher password recovery:** added request, code verification and password completion operations against PasswordReset. Challenges expire after ten minutes, cap attempts at five, use constant-time hash comparison and are consumed transactionally; successful resets rotate the user version and revoke sessions. Email delivery uses the existing Resend configuration and response contract. The active controller remains on the legacy client pending cutover.
- **Database Slice 2 — V2 school staff adapter:** added paginated staff listing, one-time-password staff creation, activation/deactivation, session revocation on deactivation, and matching audit events against SchoolUser and SchoolSession.
- **Database Slice 2 — paginated classroom lookup:** added a V2 school-scoped classroom listing with search, section/year/class filters, teacher-only assignment visibility, learner counts and pagination to match the mobile class-list response.
- **Database Slice 2 — section list response parity:** aligned the V2 section listing envelope with the active API, including school setup-review state, section configuration-review fields and an empty pending-backfill collection because that legacy workflow is absent from the clean schema.
- **Database Slice 2 — academic structure read adapter:** added a section-scoped V2 structure query for year-specific classrooms, school-wide years and subjects, class-subject assignments, periods and teachers. It retains the current top-level response keys; active year is derived from the half-open date range, and later-slice assessment/policy/comment collections remain empty until their models move.
- **Database Slice 2 — placement integrity check:** made classroom moves reject missing or mismatched open placements and non-increasing effective dates before closing the prior placement and creating the next one.
- **Database Slice 2 — catalogue conflict parity:** mapped duplicate academic-year names, classroom names and subject codes to the existing explicit API conflict codes instead of leaking Prisma uniqueness errors.
- **Database Slice 2 — explicit V2 runtime target:** extended V2PrismaService to accept local `softtech_sms_v2` by default and the configured remote Neon `neondb` only with `V2_API_REMOTE=true`. Remote runtime URLs prefer `DATABASE_URL_UNPOOLED`, fall back to `DATABASE_URL`, and are restricted to the configured pooler/direct hosts and database. No runtime connection or application cutover was performed.
- **Database Slice 2 — Guardian fields and lifecycle status:** user confirmed guardian name, relationship, phone and email belong on Student, with no guardian login. V2 schema and student create/update service inputs now use those optional fields. Applied `20261231214000_student_guardian_contacts` to remote V2; it removes `guardian_access` and the unused `PARENT` role and adds the four Student columns. Applied the lifecycle follow-up to rename `TRANSFERRED` to `TRANSFERRED_OUT`.
- **Database Slice 2 — guardian CSV import adapter:** extended the isolated V2 student import row contract to persist optional guardian name, relationship, phone and email with each imported Student in the existing atomic enrollment/import transaction.
- **Database Slice 2 — guardian contact visibility and audit:** V2 student listing now includes guardian contact values only when the caller explicitly enables the private guardian-contact projection. Student create/update audit metadata records whether contact details were supplied or changed without copying PII into the audit record.
- **Database Slice 2 — student CSV data parity:** V2 student import now preserves gender alongside the guardian fields. Export appends gender and guardian name, relationship, phone and email after the existing columns, preserving the established column order and keeping these Student fields exportable.
- **Database Slice 2 — import conflict parity:** mapped a concurrent student-import matricule uniqueness race to the established `MATRICULE_ALREADY_USED` conflict response while keeping the full import transaction atomic.
- **Database Slice 2 — student import runtime validation parity:** added V2 validation for 1–500 import rows, names, matricule, UUID scope fields, optional gender/guardian contacts and the supported custom fields before any writes. Invalid rows return row-numbered issues; valid rows keep the existing duplicate/scope checks and atomic enrollment/import audit behavior. API typecheck and `git diff --check` pass. Active route cutover remains gated on V2 authentication and entitlement coverage.
- **Database Slice 2 — mobile student year context:** the student form now limits academic-year choices to the selected class’s section, replaces a stale year selection when the class changes, and reports the selected year accessibly. Mobile typecheck and `git diff --check` pass. The V2 classroom/year payload and offline draft cutover remain incomplete.
- **Database Slice 2 — student departure lifecycle:** V2 lifecycle completion now supports `TRANSFERRED_OUT` and `LEFT` alongside archive and graduation. It verifies every active enrollment has a matching open placement before closing placements and withdrawing enrollments, sets the exact student status, and writes matching audit actions without creating a next-year enrollment.
- **Database Slice 2 — council destination rule:** user confirmed council placement may transition between Primary and Secondary sections. V2 destination scope remains same school and destination year, with no same-section restriction.
- **Database Slice 2 — student CSV export adapter:** added the V2 export with the existing CSV columns, student ordering, custom-field values, active enrollment context and `STUDENT_CSV_EXPORTED` audit event.
- **Database Slice 2 — student profile update audit parity:** made the V2 student update and `STUDENT_PROFILE_UPDATED` audit event a single serializable school-scoped transaction, preserving the active mobile endpoint’s actor and custom-field audit metadata.
- **Remote database reset — legacy table removal:** after the user chose the delete-all path, cleared all 73 public tables, including legacy data and the prior migration history, then replayed the V2 migrations. PostgreSQL metadata confirms no remaining legacy PascalCase tables and forced RLS on every school-owned table. The incomplete dump was stopped; no seed archive was retained. Local `softtech_sms` was untouched.

### Slice 2 — Academic catalogue and yearly classrooms

- [x] Add Student with school-scoped matricule uniqueness, lifecycle state, custom fields, portrait reference and lookup index.
- [x] Add school-wide Subject with school-scoped code uniqueness and an active/name lookup index.
- [x] Add Classroom scoped to one school, year and section, with a same-school class teacher relation and year-specific name uniqueness.
- [x] Add ClassSubject with same-school/year/class and subject/teacher relations, a positive coefficient check and per-class subject uniqueness. The later grading revision is authoritative: ClassSubject has no maximum-mark field.
- [x] Add Enrollment with a unique school/student/year key and a composite FK that proves its classroom belongs to that year.
- [x] Add EnrollmentPlacement with effective intervals, actor attribution, class/year constraints and database exclusion against overlapping placements. Existing placement rows can be closed while preserving history.
- [x] Replace GuardianAccess login linking with optional guardian name, relationship, phone and email fields on Student; no guardian login.
- [x] Keep fee status fields in Slice 5, where its audit note and access behavior are specified; they are not academic identity fields.
- [x] Keep the legacy `AcademicSectionBackfillReview` routes available while the active API still uses the legacy client. The clean V2 schema contains no review model; remove the legacy routes only when its consumers have moved in this staged slice/cutover.
- [ ] Migrate the corresponding API adapters and DTOs while preserving existing contracts, role gates, tenant scope, transactions and audit behavior.
- [x] Add isolated V2 school sign-in/refresh/revoke/me services, session validation, and teacher password-reset operations against SchoolUser, SchoolSession and PasswordReset. Active route wiring is still gated on the later subscription entitlement adapter.
- [x] Add V2 staff listing, invitation and status operations with temporary credentials, version changes, session revocation and audit behavior.
- [x] Implement an isolated V2 academic catalogue service for student list/create/update and year/classroom/subject creation, with school RLS scoping and audit-preserving transactions.
- [x] Add V2 setup lookups for sections, school-wide academic years and subjects, plus year/classroom scoped class-subject listing, creation and teacher assignment.
- [x] Add a section-scoped academic structure read that returns the V2 catalogue in the existing response envelope and exposes explicit classroom/year context.
- [x] Add section-scoped period creation against an explicit school-wide academic year, with same-school validation and audit behavior.
- [x] Add V2 archive, graduation, transfer-out and left operations that close active placements and end enrollments without creating a new enrollment.
- [x] Remove the staged GuardianAccess login/credential adapter and implement the Student contact fields in V2 create/update service DTOs.
- [x] Add V2 dry-run and atomic student import operations with duplicate/scope issues, initial enrollment placements and aggregate audit behavior.
- [x] Add V2 student CSV export with active enrollment context, gender, custom fields, guardian contact fields and audit behavior.
- [x] Add paginated V2 classroom listing with search/context filters and teacher-specific access scope.
- [x] Add serializable classroom teacher assignment and removal with same-school active-teacher validation and audit metadata.
- [x] Add V2 section creation and configuration review with same-school scope and audit behavior.
- [ ] Wire V2 academic catalogue operations into the existing routes after school authentication and subscription entitlement checks use V2 models.
- [x] Add an atomic, serializable V2 classroom-change operation that closes the prior placement, creates the new placement, increments enrollment version and records the actor/audit event.
- [ ] Update school web filters/forms and platform admin views to choose explicit school-wide years and section-specific periods.
- [ ] Update mobile screens and offline payloads to preserve explicit academic-year and classroom-placement context.
- [x] Generate and apply the additive Slice 2 migrations to the authorized V2 target; inspect constraints and RLS coverage in PostgreSQL metadata. Applied follow-up migrations `20261231212000_class_subject_remove_max_mark` and `20261231213000_student_transferred_out` to align with grading and lifecycle decisions. Application adapter completion remains a Slice 2 gate.
- [x] Apply `20261231214000_student_guardian_contacts` to remove guardian login storage and add Student contact fields.
- **Checks:** typechecks; duplicate student/year and cross-section/year assignment constraints confirmed by schema metadata. Do not add or run tests unless requested.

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
| Quote | One-to-many `Quote` records owned by a `SchoolLead`; staff create and send the service/price proposal by email or WhatsApp. The public inquiry form does not collect quote inputs. |
| Audit | Separate school `AuditLog` and platform `PlatformAuditLog`, with separate access policy. |
| Invites and reset | Separate `PlatformAdminInvite`, `SchoolAdminInvite` and `PasswordReset`. No generic AuthToken table. |
| Finance | Use `FinanceSnapshot`; it is calculated reporting data, not a bank settlement. |
| CMS | Remove both CMS tables and admin editing/revision endpoints. Keep public content in developer-maintained, versioned source. |
| Recovery drills | Keep `PlatformRecoveryDrill` records and evidence in the platform operational database with platform access controls and audit history. |
| Grading | Remove competency grading and CA/exam splits. Enter one numeric mark per configured grading item; preserve the school-wide year policy and scale rules. Define the exact mark-entry cadence in Slice 3. |
| Unpaid results | Enforce unpaid restrictions only for published results and report cards for students/guardian-related users. Do not block draft marks or unpublished result work. Staff access remains available. |
| Fee status | Enrollment stores `UNPAID`, `PARTIAL`, or `PAID`, `outstandingBalance`, and the update timestamp. No payment ledger, amount received, or payment reference is required. |
| Guardian | Store optional guardian name, relationship, phone and email on Student. No separate guardian profile or login. |
| Council placement | PROMOTE and REPEAT may select any classroom/section in the same school for the destination year, including transitions between Primary and Secondary sections. |
| Transfer and left | `TRANSFERRED_OUT` means the student is no longer enrolled at this school; `LEFT` means left for another reason. Both update Student lifecycle status and create no enrollment. `GRADUATED` also creates no next-year enrollment. |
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
3. **Slice 2 — Academic and placement:** add Student (including optional guardian contact fields), Subject, Classroom, Enrollment, EnrollmentPlacement and ClassSubject. Adapt APIs/apps and offline payloads in the same slice; include class-change transaction service. Gate: one enrollment/year, one active placement, no overlapping placement dates, prior marks still query through their original placement.
4. **Slice 3 — Assessment/results:** add GradingPolicy, Assessment, Mark, ResultSheet, ResultVersion, ResultComment, ReportTemplate and ReportExport. Use numeric scoring with the derived A–E policy; competency grading is removed. Enforce period/class/year/section and placement/class constraints. Gate: grade domain, approved snapshot immutability, stale-version rejection and report tests.
5. **Slice 4 — Council:** add saved cutoff and exact approved source version. Add explicit no-average decision requirement; promote/repeat destinations can be any section in the same school. TRANSFER/LEFT/GRADUATE update lifecycle with no new enrollment. Gate: atomic, idempotent council commit and all decision cases tested.
6. **Slice 5 — Fee status/access:** add enrollment fee state, status timestamp and optional audit note fields; replace fee APIs/UI in school web/mobile and enforce unpaid published-result/report denial for students while staff remain allowed. Gate: role matrix checks at API and UI; no payment amount/ledger remains.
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
