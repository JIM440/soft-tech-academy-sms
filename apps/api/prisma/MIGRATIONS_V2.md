# V2 migration notes

`schema.v2.prisma` describes Prisma-managed columns, indexes, enums, and foreign keys. The initial V2 migration also contains PostgreSQL SQL that Prisma does not represent:

- `AcademicYear` and `Period` date-range checks and the password-reset attempt bound.
- positive `ClassSubject` coefficient, non-overlapping school-year ranges, valid and non-overlapping enrollment-placement intervals.
- Forced RLS on `schools` and school-scoped tables. School-directory reads allow active schools; other School-row access requires tenant context or an active platform-admin context. Other school data requires transaction-local `app.tenant_id`.
- Each additional school-scoped table (`students`, `subjects`, `classrooms`, `class_subjects`, `enrollments`, and `enrollment_placements`) also has forced RLS with a school-context policy.

The applied migration files are immutable. For each later schema change, create a new timestamped migration from the current schema baseline, then add and review any database checks, exclusion constraints, triggers, and RLS changes that Prisma cannot express. Keep the matching context setters in `src/database-v2/v2-prisma.service.ts`. Do not use `prisma db push` for this schema.

`prisma.v2.config.ts` and `seed.v2.ts` accept local `softtech_sms_v2`; migrations also accept the explicitly configured remote Neon `neondb` target only for a command with `V2_MIGRATE_REMOTE=true`. Remote migrations prefer the configured unpooled URL, then fall back to the pooler URL; both hostnames are constrained to the same `neondb` target. Seeding remains local-only. `V2PrismaService` uses the same local target by default; runtime connections to remote `neondb` require `V2_API_REMOTE=true` and prefer `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL`. Both remote hostnames and the database name are constrained. Do not add connection strings or seed credentials to this file or the repository.
