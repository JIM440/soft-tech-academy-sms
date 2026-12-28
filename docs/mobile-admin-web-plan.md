# SoftTech mobile, admin and web delivery plan

This order keeps the mobile school app on the shared school API, then builds the separate SoftTech operator domain, then completes the institution web workspace. The platform admin is not a role inside a school tenant.

## 1. Mobile school app

### Role and navigation scope

| Role | Mobile destinations | Mobile permissions |
| --- | --- | --- |
| Teacher | Home, Classes, Marks, Results | Assigned classes/subjects/periods only; minimal class roster; save partial marks; submit for review; see assigned result information and authorized published documents. Never approve, publish, reopen, edit approved marks or view fee data. |
| School admin | Home, People, Marks, Results, Fees | Student/staff lookup, assigned mark editing where authorized, result oversight, and fee access when the ledger is implemented. |
| Principal | Home, People, Academics, Results | School oversight, academic setup visibility, result review, and authorized approval/reopen/publish controls. |
| Exam officer | Home, Academic work, Results, Documents | Authorized assessment setup/review, validation and calculations, result statistics and documents. Can recommend correction; cannot approve, publish or reopen. |
| Bursar | Home, Students, Fees | Authorized learner lookup, fee balances, externally received fee recording, reversal only when authorized, receipts and fee reports. No mark editing or online payment processing. |
| Parent | Home, Results | Demo account is linked to one child; see only approved/published child results and school-authorized report cards. No rankings, unrelated pupil information or financial records. |
| Platform operators | No mobile sign-in | Use the separate platform/admin web domain. A valid platform identity supplied to school sign-in receives a web-only response and no school session. |

The mobile navigation now gives each role at most five core tabs, removes duplicated quick links, and opens profile/settings from one header entry. It handles tablet-width layouts. The original one-page welcome screen is removed. Role authorization is checked before the mobile workspace opens. The first tenant-scoped overview API is in place for administrator, principal, exam officer, teacher and bursar dashboard counts.

### Remaining mobile work, in order

1. **Make every tab data-backed:** add paginated classes, assigned offerings, students, result runs, published documents and account endpoints. Add dependent class/subject/assessment selectors and student filters. Empty states must describe the real school setup state.
2. **Complete mark entry:** assessment roster, numeric entry, missing/absent/exempt distinctions, partial local saves, returned corrections, submission and locked-result states. Enforce role, offering, enrollment, policy and result-run versions in the API.
3. **Finish offline data and sync:** scoped minimum roster cache in SQLite, consent and retention, durable row-level outbox, idempotent sync API, retry, conflict/rejection details, access revocation purge, restart recovery and an actionable sync centre. Never label a local draft as server-saved.
4. **Complete administrator, exam and bursar workflows:** student/staff details, assignment management views, result review and approval confirmations, document preview, fee ledger and receipt records. The current Prisma schema has no fee ledger or receipt models, so fees need schema/migration/API work before the bursar page can claim real records or accept a payment record.
5. **Harden parent authentication and scope:** the local demo has a dedicated parent role, explicit linked-child access rows, a linked-children endpoint and published-only results for those linked children. Replace the demo email/password with the required school-issued student-secret grant, child-by-child re-authentication, published report delivery and online grant authorization before production use.
6. **Finish account and interaction states:** settings/language, profile and credential lifecycle, accessible dialogs/sheets, unsaved-work sign-out confirmation, loading/error/empty/blocked/expired states, safe back behavior and screen-reader review in English and French.
7. **Verify release behavior:** small Android, iPhone and iPad-sized screens, large text, keyboard, airplane mode, force-stop/reopen, retry/conflict, revoked membership, offline grant expiry, and role boundary checks. Confirm touch targets are at least 48dp and no operation reports success before the server/local durable write succeeds.

## 2. SoftTech platform admin domain

Build this as a separate web app/domain and identity flow. Platform operators must not browse tenant academic, student or fee records in routine work.

1. Define platform roles and separation of duties: super-admin, commercial/support partner and platform finance approver. Keep school staff roles and authorization in the tenant app.
2. Add the operator home and institution directory: search/filter/pagination, institution status, verified identity details, subscription coverage and audit trail. No student lists or student portraits here.
3. Add onboarding and offer requests: qualification, school verification, trial/introductory offer eligibility, assisted quotes and handoff. Support staff cannot verify their own payment evidence or set prices alone.
4. Add subscriptions and finance approval: price versions, external payment evidence, reconciliation, approval separation, refunds and audit history. Keep the commercial ledger distinct from school fee records.
5. Add controlled support access only if needed: explicit approval, time-limited, audited and read-only by default. Never silently bypass tenant isolation.
6. Add operator management, permission presets, system health, audit search, block/unblock/archive safeguards and safe school-access transfer.
7. Verify cross-tenant isolation, approval separation, audit completeness, pagination and forbidden-state behavior before enabling production operator access.

## 3. Institution web workspace

Complete the school tenant web app after mobile and the separate platform admin domain, sharing the same contracts, role policy and school data APIs.

1. Replace browser-only demo state with authenticated, tenant-scoped APIs and persisted database records. Keep demo fixtures isolated and visibly separate from production data.
2. Complete academic setup: years/periods, classes/streams, subjects, grading policy, assignments and controlled configuration.
3. Complete student/staff lifecycle: paginated search, enrollment, profiles/history, imports/exports, invitations, role changes, credential resets and archive/transfer controls.
4. Complete mark entry and result operations: responsive grade grids, validation, versioned drafts, review, calculation preview, approval, reopen reason, immutable snapshots and publication.
5. Complete documents: approved report/transcript templates, language/context selectors, preview, generated PDFs, protected temporary delivery and history.
6. Add the tenant fee ledger and receipt history that mobile bursar/admin views depend on. Separate fee access from the result access restriction policy; do not add online payment processing without a separate approved requirement.
7. Finish accessible responsive shell, pagination, empty/error/offline/blocked states, French localization, permissions audit and web/mobile contract parity.

## Product-pattern review

Fedena’s role-specific mobile dashboard and clear separation of teacher, parent and administrator tasks are useful reference points for navigation. Ed-admin’s single app with distinct role portals is a useful reference for one app and one data source. SoftTech keeps its own tighter scope: academic work first, no student portal, no parent messaging, no online fee payment and platform administration web-only.

- [Fedena mobile app](https://fedena.com/mobile_app)
- [Ed-admin platform and mobile portals](https://www.ed-admin.com/platform/)
- [Schoolbox role and community overview](https://schoolbox.education/faq/)

## Current implementation boundary

The mobile tab cleanup, real profile/settings, result update notice and local parent demo are in place. The parent account is linked to one child and reads only that child’s published class result. Production parent grants, fee ledger, mark submission/sync and document delivery still need implementation. The current UI keeps those unsupported areas explicit instead of claiming local-only changes were saved to the school.

The platform admin is a separate app at `http://localhost:3002/`. Its first implementation includes platform-only email/password authentication, first-use authenticator enrollment, platform-audience sessions, a paginated institution directory, introductory offer request tracking, operator activity and service health. The platform app does not request an institution and does not expose student, assessment or school-fee records. The first operator is provisioned through the controlled bootstrap command; there is no shared demo password.

Platform work still to complete: operator invitations and role changes, institution verification and status actions, qualification/quote handoff, versioned subscriptions and commercial payment approvals, and time-limited audited support access. Subscription and commercial finance models are not yet present, so the current app does not claim those workflows are available.
