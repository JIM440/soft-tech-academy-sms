# SoftTech platform administration

This is the platform operator app. It is separate from school sign-in and does not ask for an institution.

## Local access

Open `http://localhost:3002/`. The local launcher starts it together with the API and database. To start only this app while the API is already running, use:

```powershell
pnpm --filter @academy/admin dev
```

## Provision the first operator

There is no shared demo account. Set your own values in the ignored root `.env` file:

```dotenv
BOOTSTRAP_ADMIN_EMAIL="your platform email"
BOOTSTRAP_ADMIN_NAME="your name"
BOOTSTRAP_ADMIN_PASSWORD="a unique password with at least 16 characters"
```

Then run the controlled bootstrap once:

```powershell
pnpm --filter @academy/api admin:bootstrap
```

Sign in with that email and password. On first use, the app asks you to enroll an authenticator. Store the generated key in your authenticator app, then enter its current six-digit code to open the workspace. The setup key is encrypted in PostgreSQL using a key derived from the API signing secret. Remove the bootstrap values from `.env` after the account is created. Bootstrap does not reset or replace an existing account.

Platform sessions use a platform-only JWT audience and a separate HTTP-only cookie. School tenant accounts cannot authenticate to this app, and platform accounts cannot enter a school tenant workspace.
