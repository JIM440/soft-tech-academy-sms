# Architecture

```mermaid
flowchart LR
  W[Public website + school workspace Next.js + PWA] --> API[NestJS modular API]
  A[Platform admin Next.js] --> API
  N[Expo Android/iOS app] --> API
  API --> PG[(Neon PostgreSQL / Prisma)]
  API --> C[Cloudinary private media]
  N --> SQ[(SQLCipher encrypted draft queue)]
  W --> IDB[(IndexedDB draft queue)]
```

The API is the single authority for identity, tenant access, grading, finance, and media authorization. PostgreSQL is the system of record. PWA and native apps share versioned sync contracts and domain validation, but use IndexedDB and SQLCipher adapters respectively. Offline work is limited to permitted drafts and the client clearly reports synchronization state. Native encryption is enabled by the Expo SQLite config plugin and requires a rebuilt native binary; production verification and upgrades from a prior plaintext database remain release gates.

All application-managed files use Cloudinary authenticated assets: images, videos, PDFs, spreadsheets, and archives. Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` as API-server secrets; the API persists Cloudinary public IDs and issues short-lived private download URLs after tenant authorization. Cloudinary credentials never go to browser or mobile clients. Neon remains the PostgreSQL provider and owns database backup and point-in-time recovery.

Runtime connections use Neon pooled URLs. Schema migration and operations that require a continuous PostgreSQL session use a separate direct URL. Production runtime roles must not bypass row-level security. Cloudinary credentials remain server-side; private pupil records use authenticated delivery and short-lived, reauthorized downloads.

## Workspace paths

- `apps/api`: NestJS modular monolith and Prisma schema.
- `apps/school`: public marketing site, institution discovery, tenant-aware school workspace, and installable web shell.
- `apps/admin`: separate platform operations surface.
- `apps/mobile`: Expo Router Android/iOS client.
- `packages/contracts`, `design-tokens`, `domain-shared`, `i18n`, `offline-sync`: shared portable contracts and logic.

## Deployment ownership and URL topology

`apps/school` owns both the public website and the institution-facing school workspace. They are one Next.js deployment and one browser origin: the public site serves `/`, `/features`, and `/solutions`; institution discovery and sign-in use `/sign-in` and `/s/{slug}/sign-in`; authenticated school workspaces use `/s/{slug}/dashboard`. The school app also serves same-origin session and API proxy routes under `/api`.

`apps/admin` is a separate Next.js deployment for SoftTech platform operators. Deploy it on a separate origin from the school app so its platform-only session cookie and school session cookies remain distinct. Its public `NEXT_PUBLIC_SITE_URL` points back to the school site's public origin. Both frontend servers use `API_INTERNAL_URL` for server-side API requests; the school app also needs `NEXT_PUBLIC_API_URL` for public directory/content reads. The API is deployed independently and must allow the school, admin, and native app origins through `WEB_ORIGINS`/the mobile transport policy.

Local defaults are school/public site `http://localhost:3000`, platform admin `http://localhost:3001`, and API `http://localhost:4000/api`. Production domains, DNS/TLS ownership, and the operator who controls those domains have not been supplied in this workspace; set the app URLs and API origin per environment before deployment. Do not infer production ownership from the local hostnames or metadata fallback domain.

## Local setup

Use the root [local setup instructions](../README.md). Frontend environment templates are in `apps/school/.env.example` and `apps/admin/.env.example`; the API template is the root `.env.example`. Neon and Cloudinary provisioning is intentionally not implied by this local setup. Configure separate projects/credentials for development, demo, staging, and production before deployment.
