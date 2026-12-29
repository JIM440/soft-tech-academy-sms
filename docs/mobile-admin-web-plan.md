# Web, platform admin, and mobile delivery status

This file is the concise cross-client status page. Use the [production readiness checklist](production-readiness-checklist.md) for release work and the [feature completion checklist](feature-completion-checklist.md) for the detailed scope inventory.

## Web and PWA

The public marketing site, institution finder, school sign-in, and role-aware school workspace run in `apps/school`. Sign-in checks the current session before showing credentials. School workflows use the authenticated, tenant-scoped API. Web offline mark drafts use IndexedDB and sync through the shared idempotent protocol.

Remaining release work: browser end-to-end coverage, assistive-technology and responsive review, production domain ownership, pilot-school validation, and a staging migration/rollback rehearsal.

## Platform admin

`apps/admin` is a separate platform operator app and identity. It includes institution and commercial operations, role-gated approval flows, audit history, MFA with one-time recovery codes, customer operations, health/recovery views, and website content revisions with restore-as-draft.

Remaining release work: full role/workflow test matrix, approval lifecycle concurrency/audit coverage, production host/secrets/invitation setup, media/contact configuration, backups, and a restore drill.

## Native mobile

`apps/mobile` is the role-aware Expo Android/iOS client. School sessions use rotating refresh tokens with a rolling 20-day lifetime. Offline mark drafts use SQLCipher with a per-install key in device-only SecureStore; the first startup migrates valid drafts from the previous plaintext database and removes that source after the encrypted copy succeeds.

Remaining release work: real Android/iOS SQLCipher and migration verification, mobile workflow tests, production API/signing/store configuration, and accessibility/responsive device review.

## Shared release gate

GitHub Actions runs workspace typechecks, API tests, and API/school/admin builds. Hosted-runner confirmation, PostgreSQL migration/integration checks, browser tests, native build jobs, production separation/secrets, and operating runbooks remain open. The codebase contains fictional demo data only; production tenant policy and credentials must come from operators.
