# Feature completion checklist

This checklist tracks the requested scope from `SoftTech_Academy_System_Features_Update_Prompt.md` and `SoftTech_Academy_Admin_Panel_and_Roles.md`. A slice is complete only when its persisted API, role checks, responsive web/mobile surface where required, empty/error states, and verification are present.

## Existing foundation

- [x] Tenant sign-in, session validation, tenant-scoped API access, school/platform audience separation, and core role checks.
- [x] Base school student/staff CRUD, student transfer, academic-section setup, individual mark entry, result workflow, school fee ledger, requests, and private school documents. Fee records capture amount, payer, recording staff member, method/reference, and outstanding balance on web and mobile; legacy entries remain readable with “payer not recorded.”
- [x] Platform admin identity, MFA setup, institution onboarding, operator roles, commercial/finance modules, support grants, activity, and health pages.
- [x] Initial native SQLite mark-draft queue and secure session storage.

## School structure and people

- [x] Connect teacher assignment management to academic offerings and mobile assigned-work reads. School admins/principals can assign or unassign active teachers; changes are tenant-scoped and audited.
- [x] Add explicit, auditable class-teacher designation without widening mark permissions. Designations use a dedicated class field, an admin-only tenant-scoped endpoint, and appear in authorized mobile class listings. Mark permissions still depend on subject offerings.
- [x] Add section/year/class context filters to school student, class, assignment/marks, and result lists on web and mobile. API filters are tenant-scoped and keep teacher lists limited to assigned classes/offerings.
- [x] Complete student and staff lifecycle: student CSV import with dry-run/row errors and audited CSV export, archive/graduate/repeat flows, staff activation controls, and minimal typed student custom fields. Changes are tenant-scoped; normal student lists exclude archived/graduated records.
- [x] Add parent access administration: issue or link parent credentials, reset access with one-time temporary passwords, revoke or restore child links, and control published result eligibility.

## Academic operations and results

- [x] Add primary numeric, competency, and mixed assessment modes with section-specific, versioned grading and promotion policies.
  - [x] Persist section-specific versioned grading and promotion policies with validated numeric bands and competency scales; expose setup and history in school web Academic setup.
  - [x] Apply numeric and mixed mode gating, show the active mode/version on web and mobile entry screens, and retain the selected policy version/configuration in approved snapshots.
  - [x] Add competency-code entry to web and mobile, validate configured levels in the API, and preserve competency values in approved/published result snapshots.
  - [x] Calculate weighted subject and overall summaries from numeric or competency marks, apply configured grade bands and pass thresholds, and snapshot promotion eligibility for approved results.
- [x] Add a marks completion dashboard with missing/absent/exempt counts, learner-level missing previews, and an actionable path into authorized correction entry on web and mobile.
- [x] Add batch mark operations and a responsive web spreadsheet entry experience with roster templates, paste preview, row-level validation, version-checked saves, and per-row retry feedback.
- [x] Add reproducible approved-snapshot class statistics, tied class rankings, examination mastersheet, and prior-version mark/summary reconciliation.
- [x] Add auditable class-council decisions and previewable year rollover/promotion/repeat/transfer workflows. Preview decisions from approved result snapshots, reject stale previews, enforce same-section promotion/repeat targets, preserve enrollment history, and audit council outcomes.
- [x] Add policy-controlled honour roll and a bilingual academic comment bank persisted in approved result snapshots. Section policy versions configure eligibility thresholds; admins maintain language-specific comments; approval freezes the selected comments and honour-roll outcome in the snapshot, exposed to school and parent mobile views.
- [x] Add section/language-aware report-card and transcript templates, preview, secure PDF/ZIP generation, issuance history, and scoped downloads. School admins, principals, and exam officers can configure templates by section and language, preview approved snapshots, issue per-learner PDFs as a class ZIP, and retrieve it from audited issuance history using short-lived tenant-scoped links.

## Offline, platform operations, and readiness

- [x] Complete native sync lifecycle: idempotent operations, restart durability, bounded authorization, stale-lock conflicts, retry, and clear server/local states. SQLite drafts persist by tenant and actor with attempts/errors; interrupted syncs recover as queued; a tenant/actor-bound API ledger replays the same operation safely; bounded batches enforce current teacher assignment, section, version, and result-lock rules with per-draft conflict/rejection states.
- [x] Add scoped web/PWA IndexedDB drafts and reconnect conflict handling. Cache the dashboard shell and last authorized assignment/roster reads per tenant and account; queue per-learner drafts in IndexedDB; auto-sync on reconnect through idempotent operations; recover interrupted syncs as queued; and expose retry, conflict, and rejection states.
- [x] Encrypt native mobile SQLite drafts with SQLCipher and keep the per-install key in device-only SecureStore. Native builds without SQLCipher fail closed; first-start migration copies valid drafts from the prior plaintext database and removes that source after success. Real-device verification remains a release gate.
- [x] Add authorized full institution exit export and audited download lifecycle. School admins and principals can create tenant-scoped ZIP archives containing institutional, member-safe, student/enrollment, academic, result, fee, request, audit, media metadata, and private file records. Password hashes, authentication sessions, and prior export archives are excluded; exports are privately stored, capped at 20 MB, listed in issuance history, and delivered through five-minute tenant-scoped links with issue/download audit events.
- [x] Add backup/restore plan and auditable isolated recovery drill tracking. Document provider backup and object-storage retention, isolated restore steps, validation checks, and proposed 24-hour RPO / 8-hour RTO targets in `docs/backup-restore-runbook.md`. Super admins can record isolated staging drill evidence; the API calculates RTO, checks target outcomes, and audits records. An infrastructure operator must still perform and record the first real provider restore drill before operational readiness is confirmed.
- [x] Complete platform agreement generation/storage, migration/training tracking, custom-service lifecycle, subscription coverage enforcement, and public metric/media governance. Platform operations can generate private versioned institution agreement PDFs that schools review and accept; track migration and training dates/status; manage audited custom service transitions with separate proposal approval; enforce active date-bounded trial/paid coverage at web/mobile API access; and publish source-verified bilingual public metrics and allowlisted, consented media. Operational notes: `docs/platform-customer-operations.md`. The schema change and one-time activation trial migration are in `20261231205000_platform_operations`; apply migrations before enabling this behavior, and configure `PUBLIC_MEDIA_APPROVED_PATHS` with reviewed local public image paths.
- [x] Add contextual help and consistent loading/empty/error/retry states across school, mobile, and platform admin. School dashboard states retain their workspace retry/sign-in actions; mobile session errors now offer an explicit retry; platform admin data pages expose loading, empty, failure, refresh, and retry states with workflow guidance.
- [ ] Add API/integration/access-control and end-to-end coverage for tenant isolation, roles, imports, result locks, offline conflicts, and exports.
  - [x] Add the API test command and focused guard/controller tests for tenant-scoped live sessions, stale/revoked sessions, coverage exceptions, cross-tenant import rejection, valid tenant-scoped import commit, locked offline mark conflicts, idempotent replay without duplicate writes, invalid result publication state, export role restrictions, and tenant-scoped export download lookup.
  - [x] Add an opt-in PostgreSQL integration test against a dedicated migrated test database and a non-superuser `NOBYPASSRLS` role; verify tenant isolation for reads, cross-tenant update filtering, and rejected cross-tenant inserts. Setup instructions are in `docs/testing.md`.
  - [ ] Add browser end-to-end coverage and extend database integration coverage to import rollback, persistence across restart, approved result publication/reopen, and export archive contents/download grants. Playwright dependency resolution currently stalls before package or lockfile changes are written.

## Work order

1. ~~Connect teacher assignment management to existing section offerings and mobile assigned-work reads.~~
2. ~~Add class-teacher designation as a separate scoped capability.~~
3. ~~Add section/year/class filters with assignment-based visibility.~~ Continue in checklist order; close each slice and update this file before starting the next.
