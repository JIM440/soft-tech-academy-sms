# Deployment configuration

Provision separate development, demo, staging, and production resources. This repository does not provision Neon, Cloudinary, DNS, TLS, mail, monitoring, or CI providers.

- Set the Nest API runtime `DATABASE_URL` to a Neon pooled PostgreSQL connection.
- Set `DIRECT_URL` to the direct Neon connection for Prisma schema migration/backup jobs. Never use a privileged bypass-RLS account for API runtime.
- Set `JWT_ACCESS_SECRET` to at least 32 random bytes. In PowerShell, generate a value with `[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`; place it in an ignored `.env` file and rotate it through the deployment secret manager.
- Configure the Cloudinary Node SDK only in the API environment. Keep pupil assets private/authenticated by default; authorize every download before issuing a short-lived signed URL. Store only Cloudinary IDs and metadata in PostgreSQL.
- Set browser origins with `WEB_ORIGINS`, `NEXT_PUBLIC_API_URL` for browser-to-API calls, `API_INTERNAL_URL` for school Next route handlers, and `NEXT_PUBLIC_SCHOOL_URL` for the marketing app. Use HTTPS and exact origins in deployed environments.
- For Android emulators, the API URL defaults to `http://10.0.2.2:4000/api`. Physical-device and iOS configurations need a reachable development host or deployed HTTPS API URL.
- The Google Play link is absent until `GOOGLE_PLAY_URL` points to an approved listing. No Apple App Store link is configured.

Before handling real student records: provision and verify RLS roles, backups/restore, observability and incident process; complete local privacy/legal review; load-test and security-test the actual deployment; use institution-approved policies and report templates; and run a supervised pilot.
