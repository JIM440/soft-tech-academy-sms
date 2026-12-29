# Visual and interaction review status

This file records what exists in the current clients and what still needs a human browser/device review. Old prototype screenshots referenced by earlier versions of this matrix are not part of this workspace and are not treated as current acceptance evidence.

| Surface | Current implementation | Verification still needed |
| --- | --- | --- |
| Public marketing and institution finder | Bilingual marketing routes, CMS-backed published content, institution discovery, responsive navigation and sign-in entry in `apps/school` | Browser review at desktop, 390px, and 320px; keyboard, screen-reader, zoom, finder dialog, and error-state review |
| School workspace | Tenant-aware role panels, loading/empty/error states, imports, academic workflows, results, reports, fees, documents, exports, and IndexedDB mark drafts | Complete browser workflow and role matrix; responsive reflow and accessibility review |
| Platform admin | Separate operator sign-in, MFA/recovery, institution/commercial operations, audit, CMS preview, and revision restore | Browser workflow/role matrix; verify approval separation, MFA recovery, and narrow viewport behavior |
| Native mobile | Role-aware Expo app, SQLCipher draft database, SecureStore session, refresh/sync/retry states | Android/iOS build, 20-day refresh and process-restart behavior, offline conflicts, safe areas, accessibility, and draft migration on devices |

Current automated verification and production blockers are maintained in [feature-audit.md](feature-audit.md) and [production-readiness-checklist.md](production-readiness-checklist.md).
