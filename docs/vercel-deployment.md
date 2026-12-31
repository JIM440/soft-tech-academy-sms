# Deploying the web apps with Vercel

This repository has two Next.js apps and a NestJS API. Deploy the school and marketing app and the platform admin app as separate Vercel projects. Host the API on a persistent Node.js service and use a managed PostgreSQL provider such as Neon. The NestJS API listens on a port and is not configured as a Vercel serverless function.

## Create the projects

Create two Vercel projects from this repository:

| Project | Root directory | Config |
| --- | --- | --- |
| School and marketing | `apps/school` | `apps/school/vercel.json` |
| Platform admin | `apps/admin` | `apps/admin/vercel.json` |

Keep **Include source files outside of the Root Directory** enabled so pnpm workspace packages are available. The project configs install from the repository root lockfile and build the selected workspace app.

Assign separate production hostnames, for example `school.example.com` and `admin.example.com`. Give the school app its public marketing and school workspace hostname. Set the production URLs below to the real HTTPS origins; use the same real origins in preview-specific variables for preview deployments.

## Deploy the API and database

Deploy `apps/api` as a Node.js service on a host that supports a persistent NestJS process. Keep the service **Root Directory at the repository root**: the API imports `@academy/contracts`, and the API service needs the root workspace manifest, lockfile, and `packages/contracts` source. A service rooted at `apps/api` cannot see that workspace dependency.

Use these commands from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm turbo run build --filter=@academy/api...
pnpm --filter @academy/api start
```

The Turbo filter includes the API's workspace dependencies, so `@academy/contracts` is built before the API. A direct `pnpm --filter @academy/api build` assumes that dependency's `dist` export already exists and can fail on a clean deployment.

Use Node.js `22.22.2` (also pinned in the root `.node-version` file) and pnpm `9.15.0`, matching the repository's CI toolchain. Configure `DATABASE_URL` with the provider's pooled runtime URL and `DIRECT_URL` with its direct or unpooled URL. Run `pnpm --filter @academy/api db:migrate` as a controlled release step before sending production traffic.

Set the API `WEB_ORIGINS` to the exact comma-separated school and admin origins, with no trailing slash:

```dotenv
WEB_ORIGINS=https://school.example.com,https://admin.example.com
```

Configure `JWT_ACCESS_SECRET` as a unique secret of at least 32 characters. Add `RESEND_API_KEY` and `EMAIL_FROM` for password reset email. Add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` if private image and document storage is enabled. Leave bootstrap credentials out of the runtime service after provisioning the first platform operator.

## Configure Vercel environment variables

Set these for Production and Preview as appropriate. `API_INTERNAL_URL` must be reachable from Vercel server functions and should include `/api`.

School project:

```dotenv
API_INTERNAL_URL=https://api.example.com/api
NEXT_PUBLIC_API_URL=https://api.example.com/api
NEXT_PUBLIC_SITE_URL=https://school.example.com
NEXT_PUBLIC_SCHOOL_URL=https://school.example.com
```

Admin project:

```dotenv
API_INTERNAL_URL=https://api.example.com/api
NEXT_PUBLIC_SITE_URL=https://school.example.com
NEXT_PUBLIC_SCHOOL_URL=https://school.example.com
```

Add optional public contact variables only after replacing them with approved production values. Do not put database URLs, JWT secrets, email provider keys, or Cloudinary secrets in any `NEXT_PUBLIC_` variable.

## First production release

1. Provision an empty production database and configure API secrets.
2. Deploy the API and apply migrations.
3. Deploy the school Vercel project and verify the public site, institution lookup, sign-in, and school API proxy.
4. Deploy the admin Vercel project and verify sign-in, MFA enrollment, and its link back to the school site.
5. Provision the first platform operator with the controlled `pnpm --filter @academy/api admin:bootstrap` command, then remove the temporary bootstrap variables.

The root `.env` file is local-only and is ignored by Git. Copy only the required values into each provider's secret manager. Do not deploy the local database, local credentials, or sample school data as production data.
