# SoftTech School Management System

This is the new hosted-system workspace. The Tauri/SQLite desktop pilot remains in the parent project during migration and is not silently replaced.

## Prerequisites

- Node.js 22.13 or newer
- pnpm 9.15 or newer
- Docker Desktop (local PostgreSQL)
- Android Studio / Android emulator for native Android work; Xcode is needed for iOS builds

## Local setup

On Windows with PostgreSQL 18 installed, the one-command launcher creates an isolated local cluster in `platform/.local-postgres`, applies the schema, seeds two fictional institution listings, and starts the workspaces:

```powershell
pnpm install
pnpm local:dev
```

The generated local credentials are stored only in the ignored `platform/.env` file. The local database uses port 5434 to avoid the PostgreSQL instance already listening on port 5433. The launcher does not alter that existing database. Marketing, school, admin, and API start on ports 3000, 3001, 3002, and 4000. Expo starts its Metro server as well.

The **platform admin** is at `http://localhost:3002/`. It has its own email/password sign-in and first-use authenticator setup; it never asks you to choose an institution. There is no shared admin demo account. Set your own `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, and `BOOTSTRAP_ADMIN_PASSWORD` values in the ignored root `.env`, then run `pnpm --filter @academy/api admin:bootstrap` once. See [platform admin setup](apps/admin/README.md).

The local seed creates four fictional institution listings and school accounts for all six school roles at Mount Horizon College. Use the local-only [demo account guide](docs/demo-accounts.md) for institution and login details. These shared sample credentials are for isolated development only; platform admin access remains separately bootstrapped.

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

See [architecture](docs/architecture.md), [decisions](docs/decisions.md), and the original pilot README at `../README.md`. This scaffold does not include real Neon/Cloudinary credentials, deployment URLs, institutional policies, or production data.

Generate `JWT_ACCESS_SECRET` for a local `.env` with `[Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`.
