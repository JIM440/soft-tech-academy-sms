# Architecture

```mermaid
flowchart LR
  M[Marketing Next.js] --> API[NestJS modular API]
  W[School Next.js + PWA] --> API
  A[Platform admin Next.js] --> API
  N[Expo native app] --> API
  API --> PG[(Neon PostgreSQL / Prisma)]
  API --> C[Cloudinary private media]
  N --> SQ[(SQLite draft queue)]
  W --> IDB[(IndexedDB draft queue)]
```

The API is the single authority for identity, tenant access, grading, finance, and media authorization. PostgreSQL is the system of record. PWA and native apps share versioned sync contracts and domain validation, but use IndexedDB and SQLite adapters respectively. Offline work is limited to permitted drafts and the client clearly reports synchronization state.

Runtime connections use Neon pooled URLs. Schema migration and operations that require a continuous PostgreSQL session use a separate direct URL. Production runtime roles must not bypass row-level security. Cloudinary credentials remain server-side; private pupil records use authenticated delivery and short-lived, reauthorized downloads.

## Workspace paths

- `apps/api`: NestJS modular monolith and Prisma schema.
- `apps/marketing`: public marketing and institution discovery.
- `apps/school`: tenant-aware school workspace and installable web shell.
- `apps/admin`: separate platform operations surface.
- `apps/mobile`: Expo Router Android/iOS client.
- `packages/contracts`, `design-tokens`, `i18n`, `offline-sync`, `api-client`: shared portable contracts and logic.

## Local setup

Run `docker compose up -d` inside `platform/`, copy `.env.example` to `.env`, then run `pnpm install`, `pnpm db:generate`, `pnpm db:migrate`, and `pnpm dev`. Neon and Cloudinary provisioning is intentionally not implied by this local setup. Configure separate projects/credentials for development, demo, staging, and production before deployment.
