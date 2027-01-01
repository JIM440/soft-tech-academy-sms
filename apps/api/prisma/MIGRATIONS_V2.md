# V2 migration notes

`schema.v2.prisma` describes Prisma-managed columns, indexes, enums, and foreign keys. The initial V2 migration also contains PostgreSQL SQL that Prisma does not represent:

- `AcademicYear` and `Period` date-range checks and the password-reset attempt bound.
- Forced RLS on `schools` and school-scoped tables. School-directory reads allow active schools; other School-row access requires tenant context or an active platform-admin context. Other school data requires transaction-local `app.tenant_id`.

After changing the V2 schema, regenerate only the Prisma portion of the initial migration, then restore and review these database constraints and policies before considering the migration artifact complete. Keep the matching context setters in `src/database-v2/v2-prisma.service.ts`. Do not use `prisma db push` for this schema.

`prisma.v2.config.ts` and `seed.v2.ts` accept only a local `softtech_sms_v2` URL. Do not add connection strings or seed credentials to this file or the repository.
