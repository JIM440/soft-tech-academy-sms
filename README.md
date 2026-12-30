# SoftTech School Management System

This is the new hosted-system workspace. The Tauri/SQLite desktop pilot remains in the parent project during migration and is not silently replaced.

## Prerequisites

- Node.js 22.13 or newer
- pnpm 9.15 or newer
- Docker Desktop (local PostgreSQL)
- Android Studio / Android emulator for native Android work; Xcode is needed for iOS builds

## Local setup

On Windows with PostgreSQL 18 installed, the one-command launcher creates an isolated local cluster in `.local-postgres`, applies the schema, seeds fictional institution and school demo data, and starts the workspaces:

```powershell
pnpm install
pnpm local:dev
```

The generated local credentials are stored only in the ignored `.env` file. The local database uses port 5434 to avoid the PostgreSQL instance already listening on port 5433. The launcher does not alter that existing database. The combined public website and school workspace run on port 3000, the standalone platform admin on port 3001, and the API on port 4000. Expo starts its Metro server as well. The school app deployment owns both public routes (`/`, `/features`, `/solutions`) and school routes (`/sign-in`, `/s/{slug}/sign-in`, `/s/{slug}/dashboard`). The platform admin is a separate app/origin and links back to the school site's public origin. Set production hostnames in each frontend's environment template and in the API's allowed web origins; production DNS/TLS ownership remains to be assigned.

The **platform admin** is at `http://localhost:3001/`. It has its own email/password sign-in and first-use authenticator setup; it never asks you to choose an institution. There is no shared admin demo account. Set your own `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, and `BOOTSTRAP_ADMIN_PASSWORD` values in the ignored root `.env`, then run `pnpm --filter @academy/api admin:bootstrap` once. See [platform admin setup](apps/admin/README.md).

The local seed creates ten fictional school tenants, twelve students and accounts for all six school roles at each school. Mount Horizon College also includes classes, marks, fee balances, and school requests. Use the local-only [demo account guide](docs/demo-accounts.md) for institution and login details. These shared sample credentials are for isolated development only; platform admin access remains separately bootstrapped.

To stop the workspaces, press Ctrl+C. Stop the isolated database with `& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D .local-postgres stop` from this directory.

For other environments, use the Docker Compose setup below:

```powershell
Copy-Item .env.example .env
docker compose up -d
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm dev
```

See [architecture](docs/architecture.md), [production readiness](docs/production-readiness-checklist.md), [mobile release setup](docs/mobile-release.md), [feature coverage](docs/feature-completion-checklist.md), and [demo accounts](docs/demo-accounts.md). Production domains, credentials, institution policy, and production data still need to be supplied by their operators.

For deploying the school/marketing and platform admin Next.js apps as separate Vercel projects, see [Vercel deployment](docs/vercel-deployment.md). The NestJS API and PostgreSQL database need separate hosted services.

Generate `JWT_ACCESS_SECRET` for a local `.env` with `[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`.
