# Architecture decisions

## 2026-12-26 — Hosted platform alongside the desktop pilot

The current repository is a Tauri + SQLite desktop application with an existing academic calculation and report-card implementation. Keep that application in place while the hosted system is built in `platform/`. It remains a reference and data-migration source; it is not the backend or a production client for the new service. A deliberate data migration will be designed after the relational schema and sample exports are reviewed.

## 2026-12-26 — One API and separate clients

Use a pnpm/Turborepo TypeScript workspace with one NestJS API, one Prisma/PostgreSQL database per environment, and independently deployable marketing, school, and platform-admin Next.js applications. Add a genuine Expo React Native app in the first workspace milestone. No frontend connects directly to PostgreSQL or Cloudinary.

## 2026-12-26 — No customer data or credentials in this milestone

Use synthetic data only. Neon and Cloudinary credentials, school policies, confirmed pricing, and approved report templates have not been supplied. The workspace exposes documented configuration points and local PostgreSQL; it does not claim an isolated Neon or Cloudinary environment exists yet.

## 2026-12-26 — Tenant context and marks approval

Every tenant-owned record carries a tenant UUID. API authorization derives tenant scope from the verified identity, never from a client-controlled header. Mark mutations are permitted only while the period is in draft; school-admin approval freezes the period. Reopening requires an authorized role and reason and creates a new result version. These rules must be enforced in domain services and database constraints/RLS before real records are accepted.

## 2026-12-26 — Prisma 7 for the first schema

Prisma ORM 8 reached GA on 25 December 2026 and is the newest major, but it replaces the established `schema.prisma`/Client API with a new contract and query API. Prisma 7 remains supported with security and bug fixes through June 2028. Start on the maintained Prisma 7 line so the tenant model, SQL migration, and well-understood Nest integration can be reviewed; plan a deliberate ORM 8 evaluation after the first database slice rather than coupling the initial data migration to a one-day-old major.

## Product decisions awaiting institution validation

- Secondary-school grading, missing/absent/exempt states, rounding, ties, resits, and annual aggregation are per-school policy; no universal rule is enabled by default.
- Parent result restriction is configurable and requires local legal and school-policy review.
- Price, introductory terms, coverage rules, and public price display are not confirmed.
- Public demo and production must use separate API and database environments.
