# Local demo accounts

These accounts are seeded by `pnpm db:seed` only when `SEED_SAMPLE_DATA=true` and `NODE_ENV` is not `production`. `pnpm local:dev` enables the sample seed for its isolated local PostgreSQL database.

## School workspace

- Sign in: `http://localhost:3000/s/mount-horizon-college/sign-in`
- Institution: Mount Horizon College (`mount-horizon-college`)
- Shared demo password: `SoftTechDemo2026!`

| Role | Email |
| --- | --- |
| School administrator | `administrator@softtech.local` |
| Principal | `principal@softtech.local` |
| Examination officer | `exams@softtech.local` |
| Teacher | `teacher@softtech.local` |
| Bursar | `bursar@softtech.local` |
| Parent | `parent@softtech.local` |

The demo tenant has fictional learners and staff, class and subject assignments, a mix of completed and missing marks, one published report linked to the parent account, fee accounts with paid and outstanding balances, and school requests in open, in-review, and resolved states. The names are fictional and reflect a typical Cameroonian school community. Riverstone Academy, Greenfield Bilingual School, and Pinecrest Learning Centre are also seeded as institution directory entries.

Each of the other three listed demo schools has a school administrator account:

| Institution | Email |
| --- | --- |
| Riverstone Academy | `riverstone-admin@softtech.local` |
| Greenfield Bilingual School | `greenfield-admin@softtech.local` |
| Pinecrest Learning Centre | `pinecrest-admin@softtech.local` |

They use the same local demo password above. Those schools are seeded for administrator sign-in and institution management demos; only Mount Horizon College has the fuller academic sample records.

## Platform admin

There is deliberately no shared platform-admin password. Create a local administrator with private values in root `.env`, then bootstrap it:

```powershell
pnpm --filter @academy/api admin:bootstrap
```

Open `http://localhost:3001/` and follow the first-use authenticator setup. Keep platform-admin credentials separate from school demo accounts.

## Scope

The school demo password is public in this repository. Use it only with an isolated local database. Do not use it for a hosted environment or real school data. Demo accounts cannot authenticate as platform operators.
