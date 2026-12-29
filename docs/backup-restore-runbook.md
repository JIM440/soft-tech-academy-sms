# Backup, restore, and recovery drill runbook

## Scope and ownership

This runbook covers the Neon PostgreSQL database used by the API and Cloudinary storage used for private school images, videos, documents, reports, and exports. The application does not create database backups itself. The Neon operator must enable and monitor encrypted backups and point-in-time recovery. The Cloudinary operator must enable and monitor Cloudinary asset backup/version history.

The infrastructure owner is responsible for provider configuration, backup alerts, encryption keys, and access controls. A platform super administrator coordinates recovery and records each completed drill in **Platform administration → Recovery drills**. Never put database URLs, access keys, student details, or other credentials in the drill reference or notes.

## Targets and retention

- Target recovery point objective (RPO): 24 hours maximum data loss.
- Target recovery time objective (RTO): 8 hours to restore service and complete validation.
- Keep daily database recovery points for at least 35 days and monthly points for 12 months, unless the approved data-retention policy requires a longer period.
- Keep Cloudinary asset backups for the approved recovery window. Ensure deletion and retention rules do not remove media still referenced by the database.
- Review provider limits, region, encryption, retention, and alert delivery quarterly and after infrastructure changes.

These are operational targets. Provider settings and actual drill results must be checked; this document does not assert that backups or point-in-time recovery are already configured.

## Backup readiness

1. Configure automated encrypted database backups and point-in-time recovery in the managed PostgreSQL provider. Keep production credentials in the approved secrets manager.
2. Enable Cloudinary automatic asset backup/version history and configure account access, alerts, and retention.
3. Keep database recovery points separate from the API deployment. Confirm Cloudinary’s configured asset backup location and recovery behavior with the account operator.
4. Monitor the latest successful Neon backup and Cloudinary backup status. Page the infrastructure owner when the database backup is older than 24 hours or Cloudinary asset backup is unhealthy.
5. Maintain an encrypted copy of deployment configuration and migration history. Do not place production secrets in the copy.

## Recovery procedure

1. Declare the incident, appoint a recovery lead, record the incident time, and preserve relevant provider logs.
2. Select a database recovery point and Cloudinary asset versions from before the incident. Record provider references in the incident record, not credentials.
3. Restore into an isolated environment first. Block public traffic, outbound messaging, payment callbacks, scheduled jobs, and other production side effects. Use separate credentials and a separate database name.
4. Apply only the migrations needed to match the chosen application release. Confirm migration history and database schema before enabling the API.
5. Restore or select the matching Cloudinary asset versions. Verify that the restored database’s referenced media is present and remains authenticated/private.
6. Run the validation checklist below. Compare row counts and checksums with the provider backup metadata or pre-incident inventory; do not expose learner data in logs.
7. Record actual RPO and RTO. Get an independent operator to review the recovery point and validation before production cutover.
8. For production cutover, use the approved change process, rotate credentials if compromise is suspected, monitor errors and audit events, and retain the original recovery point until the incident owner closes the event.
9. If checks fail, keep the restored environment isolated, capture findings, correct the restore or choose another recovery point, and repeat validation.

## Isolated drill procedure

Run at least one drill every quarter and after a database, storage, or deployment architecture change. Drills use synthetic or suitably protected data and must never restore over production.

1. Select a recent backup and record its non-secret provider reference and capture time.
2. Create a disposable isolated staging database and Cloudinary test folder/namespace. Confirm outbound effects and production endpoints are disabled.
3. Restore the database and matching Cloudinary assets. Start and finish timestamps should come from the drill operator’s records.
4. Verify database integrity, migration state, tenant isolation, test-account authentication, representative student/enrollment counts, result snapshot readability, private file retrieval, and point-in-time consistency.
5. Measure actual RPO and RTO, remove the disposable restored data using the approved secure cleanup procedure, and retain only the drill evidence required by policy.
6. In Platform administration → Recovery drills, record the backup reference, timestamps, measured RPO, all eight check results, findings, and follow-up work. The API calculates RTO from the timestamps and marks a drill passed only when every check passes.
7. Assign each follow-up to an owner with a due date in the normal operational tracker. Re-drill after remediation when a failed check affects recoverability.

## Drill validation checklist

- Database integrity checks complete without errors.
- Required schema migrations are present and match the target application release.
- Tenant isolation policies are enabled and a cross-tenant access attempt is denied.
- A test account can authenticate and receives the expected role-bound access.
- Representative student and enrollment records match expected counts without printing personal data.
- Approved result snapshots can be read and remain consistent with their result versions.
- Private file objects can be retrieved through authenticated access and cannot be fetched publicly.
- Database and object state represent the same recovery point; observed data loss is within the RPO target.

## Evidence and escalation

The platform recovery-drill log stores only the isolated environment label, non-secret backup reference, timestamps, RPO/RTO, check outcomes, findings, follow-up notes, and the recording operator. Each record is available to super administrators and creates a platform audit event. Store detailed provider evidence and incident timelines in the approved restricted operations system.

Escalate missed backup targets, failed recovery checks, missing Cloudinary asset versions, or an RTO/RPO breach to the infrastructure owner and incident lead. Do not mark a drill passed until all checks have evidence.
