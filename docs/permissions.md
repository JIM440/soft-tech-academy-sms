# Access control and role boundaries

Authorization is enforced by the API. Web and mobile navigation only hide unavailable actions for clarity; they are not security boundaries. School API routes use `SchoolJwtGuard`, which verifies the school token audience and issuer, loads the active session and member from the token's tenant, and uses the current database role/version. Tenant data reads and writes use transaction-scoped tenant context. Platform routes use a separate platform audience, session guard, and role checks.

## School roles

| Capability | School admin | Principal | Exam officer | Teacher | Bursar | Parent |
| --- | --- | --- | --- | --- | --- | --- |
| Read workspace overview | Yes | Yes | Yes | Yes | Yes | Yes |
| Manage students, staff, and school profile | Yes | Yes | No | No | No | No |
| Configure curriculum and academic records | Yes | Yes | Read and selected review actions | No | No | No |
| Read and enter marks | Yes | Yes | Yes | Assigned offerings | No | No |
| Submit result runs | Yes | Yes | Yes | No | No | No |
| Review or return submitted results | Yes | Yes | Yes | No | No | No |
| Approve, publish, or reopen results | Yes | Yes | No | No | No | No |
| Read student records | Yes | Yes | Yes | Assigned classes | Yes | No |
| Read linked published child reports | No | No | No | No | No | Linked students only |
| Manage fee accounts and payments | Yes | Yes | No | No | Yes | No |
| Manage school requests and documents | Yes | Yes | No | No | No | No |

Each controller repeats role checks on mutations and scopes target records to the authenticated tenant. Teacher reads and mark writes are filtered to current assignments. Parent reports require active parent/student grants and published snapshots. School account status and role version are rechecked for each authenticated request, so disabling a member or changing their role invalidates existing access.

## Platform roles

Platform accounts use a separate identity/session and are bootstrapped or invited independently from school accounts. Platform controller methods apply explicit role allowlists. Finance and approval workflows also enforce separation of duties for the person who created an item. Platform admin uses mandatory first-use MFA setup. Platform access does not grant access to private school academic records.

## User-facing states

Lists and workflows should distinguish loading, empty, and failed requests. Empty states appear only after a successful request; failures include a useful message and a retry path where supported. Mutations report validation, authorization, conflict, and server errors without treating a failed request as an empty result. The web/mobile clients implement loading, empty, retry, and inline error states for their current workspace flows; the admin workspace shows shared request errors and section-specific empty states.
