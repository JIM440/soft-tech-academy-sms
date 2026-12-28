# Role and feature audit

Reviewed against `docs/mobile-admin-web-plan.md`, the marketing page, school web workspace, mobile workspace, platform admin workspace, and current API controllers.

## Landing page overflow

Checked the marketing page at viewport widths 320, 375, 390, 560, 760, 761, 850, 851, 1000, 1001, 1280, 1366 and 1900 pixels. The document `scrollWidth` stayed within the viewport at every width, and no visible child extended past the document edge. Horizontal overflow could not be reproduced in the current build. This does not verify every browser zoom level, translated string, or device browser.

## School roles and panel coverage

| Role | School web panels | Mobile panels | Current backed behavior | Gaps against the starting plan |
| --- | --- | --- | --- | --- |
| School administrator | Overview, students, staff, academic setup, marks, results, documents, fees, school profile, requests, audit | Home, people, marks, results, fees | Mobile overview, student/staff/class/assignment/result reads and versioned mark save use tenant-scoped APIs. | School web data is seeded and stored in `localStorage`; most edits are not school database records. Mobile fee ledger, receipt records, admin lifecycle operations, result controls and document delivery are absent. |
| Principal | Overview, students, staff, academic setup, results, documents, fees, school profile, requests, audit | Home, people, results, academics | Mobile overview and tenant-scoped student/staff/class/result reads. | Result approval, reopen, publish and academic configuration workflows are not exposed by the current mobile/API surface. Web data remains demo state. |
| Exam officer | Overview, students, marks, results, documents, audit | Home, academic work, students, results | Mobile assessment/assignment, roster and result reads; role is prevented from mark saves. | Validation/calculation review, correction recommendation, document preview and result workflow actions are absent. Web records are demo state. |
| Teacher | Overview, marks, results | Home, classes, marks, results | Assigned class/assessment scoping, result reads and optimistic-version mark saves are implemented in mobile/API. | Offline drafts/outbox and sync, submission/review flow and report/document delivery are absent. Web records are demo state. |
| Bursar | Overview, students, fees | Home, students, fees | Mobile learner reads and overview; role is denied mark editing and result API access. | No persistent fee ledger, payment recording, reversal, receipts or fee reports. The mobile fee panel is an explicit empty state. Web fee figures are seeded browser data. |
| Parent | Overview, results | Home, results | Parent-linked child lookup and published-result reads are scoped to active parent-child access. | Production parent grant/re-authentication flow and protected report-card delivery are absent. The marketing parent screenshot is illustrative. |

## Platform operator panels

The separate platform app now has overview, institution directory, offer requests, quote handoff, versioned pricing proposals, subscriptions, payment approvals, refund approvals, support access, operator management, activity, health and account panels. These workflows use platform-authenticated API routes and database records.

Operator invitations are one-time links that expire after 48 hours. Invite acceptance sets a password and requires MFA at first sign-in. Super administrators can change roles and deactivate accounts; deactivation revokes sessions, and the last active super administrator cannot be removed.

Only super administrators can verify institutions or change institution status. Activation requires verification, while suspension and archive require a reason. Commercial staff can prepare quote and price drafts; a different super administrator or finance approver must approve quote handoff and price versions. Subscription terms can reference an approved price version. Payment evidence must be reviewed by someone other than its submitter; approval activates the linked subscription. Refund decisions also require a separate reviewer and authorize external processing only.

Support access requests require a different super administrator’s approval, expire after one hour, and expose institution metadata only. They do not open school records. Every new operator, institution, quote, pricing, payment, refund and support action is written to the platform audit log.

## Cross-cutting findings

- The school web workspace currently initializes synthetic records and saves panel changes in browser `localStorage`; panel labels such as marks, fees, requests and audit log must not be treated as persisted school workflows.
- Mobile has a narrower real-data boundary: list/read APIs cover students, staff, classes, assignments and results; marks can be saved with tenant/assignment checks and version conflicts. Several visible tabs intentionally show empty states because their APIs are not implemented.
- The school fee ledger, receipts, full result lifecycle, academic setup, student/staff lifecycle, document generation/delivery, offline sync and production parent grants remain outstanding.
- Platform quote delivery, payment verification artifacts/file uploads, the external payout step for approved refunds, and support access to school diagnostic screens are not automated. Operators must complete the contact, bank verification and payout steps outside the app; platform records and approvals capture the audit trail.
- The school web workspace still uses synthetic records in browser storage. Its next functional milestone is replacing those panels with tenant APIs, then completing result and fee workflows with matching role checks.
