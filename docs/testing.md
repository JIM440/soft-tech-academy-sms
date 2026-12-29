# Test setup

## API unit and controller tests

Run the fast API suite with:

```powershell
pnpm --filter @academy/api test
```

## Mobile unit tests

Run the native client's refresh-session policy test with:

```powershell
pnpm --filter @academy/mobile test
```

This verifies that only a 401 from the refresh endpoint clears the stored session; network errors, rate limits, and server errors preserve it for retry. Device-level secure storage and offline-draft interaction tests remain a release follow-up.

Most API tests use in-memory Prisma/JWT fakes. The PostgreSQL RLS integration test runs in the same command when `TEST_DATABASE_URL` is set (including through the ignored root `.env.test`); otherwise that test is skipped.

## PostgreSQL integration tests

`apps/api/test/database.integration.test.ts` verifies PostgreSQL row-level tenant isolation. It creates temporary tenants and a student row, checks visibility through each tenant context, and removes the temporary rows afterward.

Use a dedicated test database. The configured database login must be a non-superuser with `NOBYPASSRLS`, and must have normal DML access to the migrated schema. The migration owner can create the test database, apply migrations, and grant the test role access. Never point `TEST_DATABASE_URL` at a development or production database because integration tests create and delete their own rows.

Set `TEST_DATABASE_URL` in the ignored root `.env.test` file, including the `schema=public` parameter. Load that URL into `DATABASE_URL` and `DIRECT_URL` only for migration deployment, then run:

```powershell
$line = Get-Content .env.test | Where-Object { $_ -match '^TEST_DATABASE_URL=' } | Select-Object -First 1
$testUrl = $line.Substring($line.IndexOf('=') + 1).Trim().Trim('"')
$env:DATABASE_URL = $testUrl
$env:DIRECT_URL = $testUrl
pnpm --filter @academy/api exec prisma migrate deploy
pnpm --filter @academy/api test:integration
```

The migration command must target the dedicated test database. The integration test is skipped when `TEST_DATABASE_URL` is absent.

Initial browser end-to-end specs are in `e2e/school-sign-in.spec.ts` with configuration in `playwright.config.ts`. They cover session-first sign-in routing, tenant sign-in, the institution finder, and a retryable session-service failure. They have not run because the Playwright package and browser binaries could not be installed: package registry requests reset or timed out. After installing `@playwright/test`, install Chromium with `pnpm exec playwright install chromium` and run `pnpm exec playwright test`.

`pnpm lint` currently runs TypeScript checks for each workspace. A separate ESLint configuration and dependency have not been added.
