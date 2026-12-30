# Privacy data audit (codebase review)

Scope: `apps/school`, `apps/mobile`, `apps/api`, Prisma schema/migrations, and shared packages. This records code-visible flows; deployed settings and vendor contracts were not available for inspection. Retention periods and hosting regions are not established by the source unless stated.

| Data item | Why collected/used | Where stored | Who can see it | Retention |
|---|---|---|---|---|
| School/tenant identity, address, status, public listing and branding | Configure school workspace and optional directory | PostgreSQL (`Tenant`); media assets in object storage | Platform operators; school roles for own tenant; public fields in directory | No schedule in code; `[TO CONFIRM]` |
| Student profiles, enrolments, custom fields and lifecycle | School administration and class workflows | Tenant-scoped PostgreSQL | Authorized school roles; parent links only expose permitted published child results | No schedule in code; `[TO CONFIRM]` |
| Parent accounts and parent-to-student links | Authenticate family accounts and scope results | PostgreSQL user/member and `ParentStudentAccess` records | Parent for linked child results; authorized school administrators | Account/link removal policy `[TO CONFIRM]` |
| Staff/member records, roles, assignments and credentials | Authentication and role-scoped work | PostgreSQL; password hashes/session credentials handled by auth service | User for own account; authorized school administrators; platform auth operators as configured | Account/session expiry exists; record retention `[TO CONFIRM]` |
| Assessments, marks, comments, result states, rankings and report issuance | Academic review, publication and reports | PostgreSQL; generated report/transcript files in private object storage | Assigned teachers and authorized school roles; linked parents for published child results | Academic retention/deletion `[TO CONFIRM]` |
| Fee accounts and payments/payer details | School fee and payment workflows | PostgreSQL | Authorized bursars and school administrators | Financial record schedule `[TO CONFIRM]` |
| School documents, agreements, exports, logos and other uploaded media | School operations, contract records and downloads | PostgreSQL metadata plus Cloudinary private storage when configured | Authorized tenant/platform roles; temporary signed download grants | Deletion operations exist for some assets; lifecycle/backup expiry `[TO CONFIRM]` |
| Authentication sessions and tokens | Sign-in, refresh and logout | PostgreSQL session records; school web HTTP-only cookies; mobile SecureStore (web uses sessionStorage) | Auth service and session holder; browser scripts cannot read HTTP-only school web cookies | Access token/cookie 10 minutes; server refresh session expires after 20 days; mobile expiry `[TO CONFIRM]` |
| Offline mark drafts and sync attempts/errors | Allow mark entry without a connection and later sync | Encrypted SQLite on native mobile with SecureStore key; legacy plaintext DB migration deletes old DB; mobile web uses sessionStorage for auth only | Device user; authorized sync endpoint after authentication | Until removed/synced on device; cleanup schedule `[TO CONFIRM]` |
| Audit events, request IDs and report-download grants | Security review and traceability | PostgreSQL `AuditEvent`; application/provider logs may also exist | Authorized platform operators and tenant administrators as role permits | No schedule in code; `[TO CONFIRM]` |
| Public offer/enquiry form: school name, contact name, email, phone, town and learner-count band | Respond to school sales enquiries | API/database offer-request records | SoftTech platform staff with relevant access | No schedule in code; `[TO CONFIRM]` |
| Public testimonials and publication consent flag; public institution directory data | Display opted-in school stories and listings | PostgreSQL; selected fields served publicly | Public for approved listing/testimonial fields; authorized platform staff for full record | No schedule in code; consent withdrawal workflow `[TO CONFIRM]` |
| Device/browser identifiers or analytics events | No analytics/tracking SDK or marketing cookie found in reviewed app source | No app-level analytics store identified; infrastructure access logs unknown | `[TO CONFIRM]` for hosting/provider logs | `[TO CONFIRM]` |

## Open deployment and governance facts

- Database and API hosting country/region, Cloudinary account region, subprocessors and cross-border transfer safeguards: `[TO CONFIRM]`.
- Backup retention, database log/access-log retention, deletion propagation and disaster-recovery copies: `[TO CONFIRM]`.
- Official SoftTech legal entity, privacy contact, applicable legal bases, controller/processor allocation and child/guardian consent process: `[TO CONFIRM]`.
- Rights-request identity checks, response deadlines, export format and complaint authority/contact: `[TO CONFIRM]`.
- Actual production cookies, mobile session expiry and service/incident notification commitments: `[TO CONFIRM]`.
