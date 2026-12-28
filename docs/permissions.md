# Initial capability matrix

This matrix records intended boundaries; it is not proof that every API route has been implemented. The current API slice only implements public institution lookup, offer enquiries, and school session endpoints.

| Capability | School admin | Principal | Exam officer | Assigned teacher | Bursar | Platform admin |
|---|---:|---:|---:|---:|---:|---:|
| Manage school staff, classes, students, years | Yes | Yes | No | No | No | Onboarding support only |
| Enter marks before submission | Yes | Yes | Yes | Assigned offerings only | No | No |
| Submit a class result run | Yes | Yes | Yes | No | No | No |
| Approve / publish result run | Yes | Yes | No | No | No | No |
| Reopen published run with reason | Yes | Yes | No | No | No | No |
| Record school fee payments | If assigned | If assigned | No | No | Yes | No |
| Manage subscriptions / commercial ledger | No | No | No | No | No | MFA-protected role only |
| Read parent result grant details | School admin / authorized delegate | School admin / authorized delegate | No | No | No | No |

Every private controller must resolve the tenant from a verified session, use transaction-scoped tenant context, and repeat assignment/role checks in the domain service. Client hiding is not authorization. Platform and school tokens have distinct audiences. Platform MFA and the full role-guard layer remain unimplemented.
