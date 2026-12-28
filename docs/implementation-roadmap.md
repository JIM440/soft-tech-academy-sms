# SoftTech Academy implementation roadmap

This roadmap separates the supplied feature and role prompts into deliverable slices. The prompts are product requirements; repository instructions and existing workspace changes remain authoritative for implementation mechanics. Do not represent a slice as complete until its API authorization, persisted data, client workflow, migration, and verification are present.

## Baseline found

- NestJS + Prisma school API has tenant-scoped mobile reads, mark saves with version checks and result-lock checks, and scoped parent published-result reads.
- Platform operator administration, pricing, subscriptions, approvals, support grants, audit, and website content already exist in the current workspace (some files have pre-existing uncommitted edits).
- School web has a broad workspace UI but its panel data is synthetic/browser-local and is not the school system of record.
- Mobile has role-aware navigation and local SQLite infrastructure, but durable academic outbox/sync and several role workflows are not complete.
- Academic model currently has one implicit class/subject/year context, one teacher per offering, no sections, and no class teacher assignment.
- Fees, student/staff lifecycle endpoints, academic result lifecycle, document delivery, and school exports are incomplete.

## Delivery slices and client coverage

1. **Academic result integrity (API started):** tenant-scoped submit/review/approval/publication/reopen transitions; approval snapshots; immutable historical versions; lock enforcement and audit trail. Surface authorized actions in school admin/principal web and native screens; review-only actions in exam-officer screens; parent published snapshots only. Platform admin gets operational visibility only, never routine pupil marks.
2. **Academic structure:** section-aware schema and migration with review-safe legacy backfill; sections, year/class/subject offerings, policy versions, assignment joins and class-teacher designations. Add full school admin web setup and mobile summary/secure web handoff; platform admin handles institution onboarding metadata, not school grading policy.
3. **Students and staff:** lifecycle APIs, stable matricule generation, validated imports, enrollment history, class-teacher and multi-offering assignments, least-privilege role checks. Add school admin web and mobile authorized people flows; platform operator tools remain institution lifecycle and onboarding only.
4. **Marks operations:** completion dashboard, validation/exceptions, online batch operations, primary competency mode, policy-based calculations, mastersheets, honour roll and comment bank. Add responsive web grid, native entry/review, and admin review tools according to school role; platform operator has no marks workflow.
5. **School web conversion:** replace demo/localStorage records with persisted APIs, including student/staff/academic/results screens and role-specific controls. This is the primary administrator workspace and must include responsive PWA behavior.
6. **Fees and parent access:** manual external-payment ledger, receipts/reversals, delegated restrictions, secure parent grants and published report access. School admin/bursar web and mobile surfaces; platform subscription/coverage remains a separate operator admin workflow.
7. **Reports and exports:** configurable language-specific templates, approved snapshot documents, issuance history, scoped academic exports and institution exit bundle. School web-first generation with authorized mobile preview/download and parent limited published access; platform admin sees export status/audit only.
8. **Offline and native parity:** durable IndexedDB/SQLite draft outboxes, sync status/conflict handling, section-aware mobile work and secure scoped caching. Validate role parity across web/PWA and native without making online-only actions available offline.
9. **Operational readiness:** backup/recovery controls, help, audit coverage, access states, deployment/demo separation and verification across school web, mobile, platform admin and API.

## Data safety

No production database reset or destructive migration is permitted. Existing records must retain identifiers and historical snapshots. Any ambiguous legacy academic section mapping must be marked for administrator review before the affected data can be used in section-specific official results. Pilot school policy and sample report validation are required before claiming official primary or national compliance.
