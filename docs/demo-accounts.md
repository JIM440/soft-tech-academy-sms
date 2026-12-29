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

The seed creates ten fictional school tenants. Each has twelve students and accounts for school administrator, principal, examination officer, teacher, bursar, and parent roles. The nine additional schools use account emails in the form `<school-slug>-<role>@softtech.local` (role labels: `administrator`, `principal`, `exams`, `teacher`, `bursar`, and `parent`). They all use the shared local demo password above.

Mount Horizon College also includes class and subject assignments, a mix of completed and missing marks, one published report linked to the parent account, fee accounts with paid and outstanding balances, and school requests in open, in-review, and resolved states. The names are fictional and reflect a typical Cameroonian school community.

Each of the other three listed demo schools has a school administrator account:

| Institution | Email |
| --- | --- |
| Riverstone Academy | `riverstone-academy-administrator@softtech.local` |
| Greenfield Bilingual School | `greenfield-bilingual-school-administrator@softtech.local` |
| Pinecrest Learning Centre | `pinecrest-learning-centre-administrator@softtech.local` |
| Coastal Heights School | `coastal-heights-school-administrator@softtech.local` |
| Bambui Valley Academy | `bambui-valley-academy-administrator@softtech.local` |
| Green Savannah College | `green-savannah-college-administrator@softtech.local` |
| Sunrise Bilingual Academy | `sunrise-bilingual-academy-administrator@softtech.local` |
| Kribi Oceanview School | `kribi-oceanview-school-administrator@softtech.local` |
| Maroua Northstar College | `maroua-northstar-college-administrator@softtech.local` |

The other five role accounts at each school follow the same email pattern with role labels `principal`, `exams`, `teacher`, `bursar`, and `parent`. All sample accounts use the same local demo password above. Mount Horizon College has the fuller academic sample records; the other schools have student directory records and role accounts for sign-in demos.

## Platform admin

There is deliberately no shared platform-admin password. Create a local administrator with private values in root `.env`, then bootstrap it:

```powershell
pnpm --filter @academy/api admin:bootstrap
```

Open `http://localhost:3001/` and follow the first-use authenticator setup. Keep platform-admin credentials separate from school demo accounts.

## Scope

The school demo password is public in this repository. Use it only with an isolated local database. Do not use it for a hosted environment or real school data. Demo accounts cannot authenticate as platform operators.
