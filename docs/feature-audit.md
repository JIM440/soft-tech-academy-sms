# Current feature audit

This audit reflects the current workspace source and automated checks. A feature being present in the code does not replace browser, device, pilot-school, or production-infrastructure validation.

## School roles and panels

| Role | Web panels | Mobile panels and API-backed work | Remaining validation |
| --- | --- | --- | --- |
| School administrator | Overview, students, staff, parent access, academic setup, marks, results, documents, fees, profile, requests, audit | Overview, students, staff, classes, academics, marks, results, fees, documents, exports and offline mark drafts | Role-by-role browser/device tests, pilot policy checks, and staged migration/backup rehearsal |
| Principal | Overview, students, staff, parent access, academic setup, results, documents, fees, profile, requests, audit | Overview, people, academics, results, fees and reports | Validate approval and promotion policies with a pilot school; browser/device role checks |
| Examination officer | Overview, roster/student views, marks, results, reports/documents, audit | Assigned academic work, marks, results and report access | Verify the complete review path and permissions in browser/device tests |
| Teacher | Overview, assigned marks and results | Assigned assessments, version-checked marks, queued offline drafts, reconnect sync, conflicts and retry | Verify airplane-mode/process-restart behavior on native devices and complete browser tests |
| Bursar | Overview, learner lookup, fee accounts/payments and documents | Fee work and authorized learner lookups | Validate receipt/payment rules and role boundaries with school operators |
| Parent | Overview, linked children and published results/reports | Linked-child results and authorized report access | Pilot parent onboarding and report delivery; verify role isolation end to end |

School navigation now renders persisted API-backed panels. The retired local-state panel fallback is not reachable from navigation. Web offline mark drafts use IndexedDB; native mobile drafts use SQLCipher backed by a device-only SecureStore key, and first-start migration copies prior plaintext drafts into encrypted storage. Queued drafts remain until server acceptance; conflict/rejected drafts remain until user action. Native upgrade behavior still needs device verification.

## Platform admin panels

The platform app includes overview, institutions, introductory offers, service requests, quotes, pricing, subscriptions, payment and refund approvals, partnership finance, partner distributions, support grants, website content, customer operations, operators, activity, recovery drills, system health, and account settings.

Platform access uses separate identities and sessions. Operator invites require MFA; enrollment validates a TOTP before saving the secret and provides single-use recovery codes. Approval routes enforce role allowlists and distinct-actor checks in the supported workflows. Admin-browser/API role-matrix tests are still missing.

Website content has bilingual drafts, publication controls, approved local media selection, desktop/mobile previews, unsaved-change confirmation, version checks, and audited revision restore as draft. Production media allowlists and public business contact values still need configuration.

## Verified in this workspace

- API unit/controller plus PostgreSQL RLS suite: 27 tests pass, including school refresh expiry/rotation, MFA enrollment/recovery, tenant isolation, website-content restore/stale-version checks, support-grant safeguards, price-review separation/atomic audit, and representative platform role boundaries.
- API, school web, and platform-admin typechecks/builds pass; mobile TypeScript check passes.
- `pnpm lint` passes, but frontend `lint` scripts currently run TypeScript checks only; a real ESLint configuration/dependency is not present.
- An isolated test database is migrated through the current migration set. The main development database has not had the current release migrations rehearsed.

## Still open for production

- Browser end-to-end coverage for sign-in/session routing, role separation, imports, marks/results, reports, exports, content publication, and offline recovery.
- Keyboard, screen-reader, zoom, responsive interaction and real Android/iOS device verification. A prior Android JavaScript bundle export is not a native release build.
- Production domains, HTTPS, secrets, API/storage separation, operator invitation delivery, public-media allowlist, legal/support/contact links, hosted CI confirmation, and staged release settings.
- Provider-managed database/object backups and the first isolated restore drill.
- Staging migration/rollback rehearsal with a verified backup; never apply pending migrations to production from this development workspace.
- Pilot-school validation of grading, promotion, report templates and official-output rules.
- Native SQLCipher binary and database-upgrade verification on Android/iOS devices.

The ordered release checklist is in `docs/production-readiness-checklist.md`; the feature inventory is in `docs/feature-completion-checklist.md`.
