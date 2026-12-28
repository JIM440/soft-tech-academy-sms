# Data model

The initial relational model is in [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma), with its first PostgreSQL migration in [`apps/api/prisma/migrations/20261226000100_init/migration.sql`](../apps/api/prisma/migrations/20261226000100_init/migration.sql).

```mermaid
erDiagram
  TENANT ||--o{ TENANT_MEMBER : has
  TENANT ||--o{ ACADEMIC_YEAR : owns
  TENANT ||--o{ SCHOOL_CLASS : defines
  TENANT ||--o{ STUDENT : enrolls
  STUDENT ||--o{ ENROLLMENT : has
  ACADEMIC_YEAR ||--o{ ENROLLMENT : groups
  SCHOOL_CLASS ||--o{ ENROLLMENT : contains
  SCHOOL_CLASS ||--o{ SUBJECT_OFFERING : teaches
  SUBJECT ||--o{ SUBJECT_OFFERING : offered
  TENANT_MEMBER ||--o{ SUBJECT_OFFERING : assigned
  ACADEMIC_YEAR ||--o{ ACADEMIC_PERIOD : contains
  ACADEMIC_PERIOD ||--o{ ACADEMIC_PERIOD : nests
  ACADEMIC_PERIOD ||--o{ ASSESSMENT : schedules
  SUBJECT_OFFERING ||--o{ ASSESSMENT : assessed
  ASSESSMENT ||--o{ MARK : records
  ENROLLMENT ||--o{ MARK : receives
  ACADEMIC_PERIOD ||--o{ RESULT_RUN : reviewed
  RESULT_RUN ||--o{ RESULT_SNAPSHOT : versions
```

All school records carry a `tenantId`. Composite foreign keys ensure that enrollment, classes, students, academic years, subject offerings, assessments, and marks refer to rows in the same tenant. Login identity is unique by `(tenantId, normalizedEmail)`, so the same normalized email may be a distinct account in two schools.

The grading engine requires an explicit `GradePolicy` and records missing, absent, exempt, and scored marks separately. No universal school policy is seeded. Result snapshots are append-only and include a version. The SQL migration forces RLS on tenant tables and requires transaction-local `app.tenant_id` context for private queries. Runtime must connect as a role without `BYPASSRLS`.

The schema does not yet model all requested domains: fees, subscription contracts, payment evidence, partnership ledger, parent grants, school requests, job queue, or legal retention. Add those only with validated rules and provider integration.
