# Joballa patterns for Softtech Academy

This plan transfers interaction patterns from Joballa to Softtech while keeping Softtech's school workflows, permissions, and role-specific behavior intact. Mobile tab order must follow measured or observed task frequency for each role; tabs are not ordered for visual symmetry.

## Slices

1. **Sign-in density and form rhythm (current slice)**
   - Reduce unnecessary vertical spacing in web and native mobile sign-in forms.
   - Keep labels, field errors, password visibility, institution selection, recovery, and accessible touch targets clear.
   - Check short-screen and keyboard behavior.
2. **React Query request and state foundation (all apps)**
   - Move server reads and mutations in web, admin, and mobile onto shared React Query patterns where the runtime supports them.
   - Use query keys scoped by institution, role, and filters; configure retries and stale times deliberately.
   - Replace hand-rolled request loading/error flags with query and mutation state (`isPending`/`isLoading`, `isError`, `isSuccess`, `isFetching`) and preserve clear empty, offline, and retry states.
   - Invalidate or update affected queries after mutations; cancel or ignore stale requests and avoid duplicate fetches.
   - Keep local form drafts, offline mark drafts, and session/security flows in their appropriate stores rather than treating them as server query state.
3. **Mobile navigation by role and task frequency**
   - Keep a small set of high-frequency destinations in bottom tabs per role.
   - Put the rest in a discoverable More sheet, preserving role permissions and selected-state feedback.
   - Revisit order using staff feedback or usage data when available.
4. **Mobile refresh, loading, empty, and retry states**
   - Add pull-to-refresh only to useful data views; keep it from erasing offline drafts or interrupting mark entry.
   - Standardize clear loading, empty, stale/offline, and retry messages.
5. **Mobile filters and search**
   - Use focused sheets for multi-filter flows; keep primary search visible.
   - Debounce remote search, reset paging on query/filter changes, and prevent stale responses.
6. **Mobile row actions and confirmations**
   - Put secondary actions behind accessible overflow/sheets; keep frequent or consequential actions visible.
   - Use branded, consistent confirmation dialogs for destructive or workflow transitions.
7. **Web school workspace responsive lists and dialogs**
   - Make narrow-screen data lists scannable as labeled cards where appropriate.
   - Standardize action menus, detail panels, dialog sizing, focus handling, and mobile bottom-sheet behavior.
8. **Platform admin consistency**
   - Apply shared search cadence, responsive list controls, status feedback, and progressive detail across platform admin pages.
   - Keep role navigation short and status counts linked to actionable queues.
9. **Public web consistency**
   - Carry across consistent form controls, responsive spacing, status feedback, loading/empty states, and clear calls to action.
10. **API module organization**
   - Organize Nest controllers and services by feature under `src/modules/`, with shared infrastructure in an explicit core area.
   - Keep HTTP routes, DTO/contracts, permissions, and service behavior stable while moving one feature boundary at a time.
   - Keep this slice separate from database simplification/migration work and mobile client work: do not edit Prisma schema or migrations, change API payloads, or alter mobile request behavior as part of file/module organization.
   - Use the API typecheck and existing route/controller coverage as verification after each move; defer service extraction when it would change transaction boundaries or database behavior.

## Slice 1 acceptance criteria (partially open)

- Web: tighten the sign-in form gaps and label spacing and slightly reduce the oversized institution chooser while retaining 44 px or larger controls.
- Mobile: reduce excess vertical spacing around fields and form sections while retaining 48 px input targets and keyboard-aware scrolling.
- Verify with the relevant app typechecks and diff checks.

## Mobile tab order assumptions to validate

- Teacher: Home, Classes, Marks, Results.
- School administrator: Home, People, Marks, Results; Fees and less frequent modules in More.
- Principal: Home, People, Results, Academic setup.
- Exam officer: Home, Results, Academic work; Students and other modules in More.
- Bursar: Home, Students, Fees.
- Parent: Home, Results.

These are initial role workflow assumptions. Reorder when real usage indicates a different frequency.

## Progress audit

Status is based on implementation and typecheck evidence in this workspace. A slice is complete only when its stated behavior is implemented across its listed surfaces and relevant checks pass.

| Slice | Status | Evidence and remaining work |
| --- | --- | --- |
| 1. Sign-in density and form rhythm | Partial | Web school and mobile sign-in spacing was tightened. Mobile typecheck passes. Still needs short-screen and keyboard visual review; platform admin sign-in and institution chooser sizing have not been checked. |
| 2. React Query request and state foundation | Partial | All three apps now have a QueryClient provider. Mobile has query-backed workspace, lists, linked children, academic options, fees, staff/student/result actions, assessment roster reads, per-mark saves, batch draft sync, and both public institution finders; sign-in and password-reset request/verification use mutations. Admin primary page reads and recovery-drill history/recording use query/mutation state; school workspace profile, paginated audit log, requests, documents, agreements, institution export history, report issuance setup/history, result setup/run lists, on-demand snapshot reconciliation, class council history/transfer options, academic section/structure reads, student roster/setup options, parent-link/student-option lists, staff directory, searched fee accounts, fee setup options, and overview/linked-child reads use tenant-scoped queries. School request create/status, document upload/delete, institution archive creation, agreement responses, result run create/transitions, report template/preview/issue actions, class council preview/decision commit, academic setup saves, student create/lifecycle/import actions, parent-access issue/update/reset actions, staff invite/status actions, fee account creation, payment recording, and payment reversal use mutations; secure or file download grants remain imperative commands. Session persistence remains in its security flow. Other school dashboard requests and remaining admin mutations/reads are still manual; migration is not complete across all apps. |
| 3. Mobile navigation by role and task frequency | Complete | The role tab order follows the agreed frequency priorities for teachers, school administrators, principals, exam officers, bursars, and parents. Less frequent destinations are in the More sheet. No product usage telemetry is available; future staff feedback can refine the established order. |
| 4. Mobile refresh, loading, empty, and retry states | Partial | Pull-to-refresh invalidates active mobile queries and is disabled on Marks to avoid interrupting mark entry; local offline drafts are not query state and remain untouched. List, academic setup, fee, and mutation loading/error/retry feedback is present. Stale/offline messaging and remaining local/device workflows still need a systematic pass. |
| 5. Mobile filters and search | Complete | Remote list search is debounced at 320 ms. Section, academic year, and class filters are staged in a focused bottom sheet and applied together. Search and applied filters are part of the infinite-query key, which restarts paging at page one and keeps results scoped to the current input state. |
| 6. Mobile row actions and confirmations | Partial | Result actions collapse under More actions; role More navigation uses a bottom sheet. Sign-out, staff activation, student transfer/lifecycle, and result workflow transitions now use a shared branded confirmation sheet with horizontal actions, destructive styling where appropriate, Android back dismissal, and safe-area spacing. Other consequential actions and broader dialog consistency still need review. |
| 7. Web school workspace responsive lists and dialogs | Partial | Responsive dialog sizing and shared row action menus exist. Workspace dialogs now receive initial focus, trap Tab navigation, close on Escape, and restore focus when dismissed. Document deletion, institution export creation, and institution agreement decisions use the shared confirmation dialog instead of browser confirmation. Tables inside module wrappers now show header-derived labels as stacked cards on narrow screens. The routed dashboard’s live data tables are inside those wrappers; direct table markup found by the audit is in the older unreferenced `WorkspaceSection`. Remaining dialog flows still need review. |
| 8. Platform admin consistency | Partial | Platform admin search is debounced, overflow actions exist, and card layout now derives cell labels from table headers. React Query drives the primary page loader and recovery-drill history/recording, with keyed filters, retry, refresh, and mutation invalidation. Offer and service request updates, quote creation/status, pricing proposal/approval/rejection, subscription creation/status changes, payment submission/approval/rejection/reversal, refund submission/approval/rejection, institution create/update/admin-invite/subscription actions, operator creation/deactivation, support grant request/approval/rejection/revocation, website content create/save/publish/hide/revision restore, and customer operations actions now use mutations and invalidate their page queries. Support metadata, website content/media/revision lists, and customer operations reads are query-backed. Other request flows, page-wide responsive/status treatment, and remaining interaction consistency still need review. |
| 9. Public web consistency | Partial | The public site already has a responsive mobile navigation drawer, compact mobile offer sheet, responsive feature and report cards, and bilingual navigation. The Android distribution status now loads lazily through a React Query query. Public testimonial and institution preview requests and the offer form mutation still need migration; responsive browser review across compact phones, tablets, and desktop remains open. |
| 10. API module organization | Partial | Shared Prisma and object storage providers are in a global CoreModule. Public endpoints are registered through PublicModule; school/platform authentication through AuthModule; school mobile, academic, results/report, and workspace/export endpoints through school feature modules; and platform business endpoints through PlatformModule. Domain-service extraction from the larger school/platform controllers and a final module-boundary review remain. Scope explicitly excludes Prisma schema/migrations, API contract changes, and mobile client behavior. |

## Monorepo deployment comparison

- Joballa uses pnpm workspaces and Turbo. Its API Docker build uses `turbo prune` so the backend image receives the workspace packages it needs.
- Softtech also uses pnpm workspaces and Turbo, but the API deployment instructions previously called `pnpm --filter @academy/api build` directly. The API imports `@academy/contracts` through its package `dist` export, so a clean host may not have the contracts output required by that direct command.
- The API deployment guide now keeps the service rooted at the repository root and builds with `pnpm turbo run build --filter=@academy/api...`. Turbo's dry-run and actual build confirmed that this task includes `@academy/contracts#build` before `@academy/api#build`; both tasks completed successfully locally.
- Added `.node-version` with `22.22.2` to match the current local Node runtime and CI's Node 22 line. Keep the host's pnpm version at the root `packageManager` version, `9.15.0`.
- The user has confirmed API hosting is where deployment fails, but has not yet provided the provider name or exact build log. The repo-level workspace/build issue is corrected in the deployment guide; verify the provider settings and remaining runtime/configuration failures against that log.

### Latest completed work

- Mobile student creation: cached class/year options, same-section validation, React Query mutation state, and record refresh.
- Mobile staff creation and activation: React Query mutations with pending/error state and record refresh.
- Mobile result run creation and transitions: query-backed setup options, mutation state, reason validation, and list refresh.
- Mobile student edit/transfer/lifecycle options load through a query with explicit loading and retry feedback.
- Mobile student profile edits, transfers, and repeat/graduate/archive actions now use React Query mutations. Pending and error feedback comes from mutation state, and successful changes invalidate student records. Same-section and active-enrollment validation remains in place.
- Assessment roster loading uses a tenant/assessment-scoped query with a retry state. Per-student mark saves and batch draft synchronization use mutations with pending/error feedback. Saves retain version checks and the existing offline queue fallback; batch sync retains per-draft applied/conflict/rejected outcomes and retry metadata, then refreshes the roster cache.
- Staff deactivation/reactivation, student transfer and lifecycle changes, and result workflow transitions now ask for confirmation before mutation. Destructive actions use destructive confirmation styling; row actions remain grouped behind the existing More actions panel where applicable.
- Mobile sign-out, staff access changes, student transfer/lifecycle changes, and result workflow transitions now share a branded confirmation sheet. Its side-by-side actions meet the 48 dp minimum height, it handles Android back and backdrop dismissal, and its bottom padding respects the safe area. Publish/approve actions are presented as workflow confirmations rather than destructive actions.
- Mobile list search now waits 320 ms before changing the React Query key; search/filter changes use a new infinite-query key and restart from page one.
- Mobile section, academic year, and class filters now live in a bottom sheet with staged selections, clear, cancel, and apply actions. Applying updates all three filters together.
- Mobile academic setup now loads through a tenant-scoped query with retry feedback instead of a hand-managed effect.
- The mobile institution finder now uses a debounced, filter/page-scoped React Query read with built-in retry and refetch states. Credential sign-in and password recovery remain in the security/session flow.
- School workspace dialogs now move focus inside on open, trap keyboard Tab navigation, close on Escape, and restore the previously focused element on close.
- School workspace tables inside `.module-table-wrap` now receive `data-label` values from headers and switch to labeled record cards below 760 px; tables outside those wrappers remain to be reviewed.
- Mobile fee payment pending/error feedback now reads from the React Query mutation; success clears that account’s local form drafts and invalidates fee accounts.
- Mobile pull-to-refresh now refreshes active `mobile-*` queries across the current view and shows the shared fetching state. It is disabled on Marks so mark entry and offline drafts are not interrupted.
- Platform admin card mode now populates each table cell’s `data-label` from its column heading, enabling the narrow-screen card labels already defined in CSS.
- Platform admin now has a shared React Query client. Recovery-drill history uses query loading/error/refetch state, and recording uses a mutation with pending/error feedback and query invalidation on success.
- The platform admin’s primary page loader now uses a React Query key scoped by operator, page, paging, debounced search, and status. Query pending/error/refetch state drives page feedback, and successful admin mutations invalidate cached platform page data.
- The school workspace audit log now uses a tenant/page-scoped query with React Query loading, error, retry, refresh, and pagination state.
- School report issuance setup/history now load with a tenant/role-scoped query; template save, approved snapshot preview, and ZIP issuance use mutation pending/error state, and successful writes invalidate the report query. Secure download grants remain imperative actions.
- School result setup choices and filtered result runs now use tenant/role/context-scoped React Query keys. Creating runs and result transitions use mutations with query invalidation; loading, retry, and pending feedback read from query/mutation state.
- Approved snapshot reconciliation now uses an on-demand run-scoped query, with query-driven compare, refresh, pending, error, and retry states.
- School request lists now use a tenant/role-scoped query; create and status changes use a mutation with pending/error state and query invalidation.
- School documents now use a tenant/role-scoped query and upload/delete mutations with pending/error state and invalidation. Delete uses the shared workspace confirmation dialog; short-lived download grants remain imperative commands.
- Institution export history now uses a tenant/role-scoped query, and archive creation uses a mutation with pending/error state and invalidation. Archive creation now uses the shared workspace confirmation dialog; expiring download grants remain imperative commands.
- Institution agreements now use a tenant/role-scoped query and a mutation for accept/reject with pending/error state and invalidation. Agreement decisions use the shared workspace confirmation dialog; secure PDF download grants remain imperative commands.
- Class council history and transfer destination options now use tenant-scoped queries with loading, retry, refresh, and error state. Preview and decision commit use mutations; a successful commit invalidates council history.
- Academic section lists and selected section structures now use tenant-scoped queries with initial loading, retry, and refresh state. Section, curriculum, grading, assignment, review, and backfill saves use a mutation that invalidates both section and structure queries.
- Student roster filters and setup options now use tenant-scoped queries. Student creation, lifecycle changes, and CSV import use mutations with pending/error state and roster invalidation; CSV download remains an explicit file command.
- Parent links and student options now use tenant-scoped queries. Issuing access and changing link eligibility use mutations that invalidate the links list; credential reset uses a mutation that surfaces the one-time temporary password.
- The staff directory now uses a tenant-scoped query with loading, refresh, and retry states. Staff invitations and activation changes use mutations that invalidate the directory; the one-time password remains visible in the existing focused dialog.
- School fee accounts are queried by tenant and search value, with a 300 ms input debounce. Setup options load through a tenant-scoped query; account creation, payment recording, and reversals use mutations that invalidate matching fee-account results.
- Workspace overview cards and parent linked children now use tenant-scoped queries, with role-gated child loading and explicit retry/loading states.
- Platform offer request status, assignment, and internal-note changes now use a React Query mutation; successful updates invalidate the keyed offer list instead of issuing a separate manual refresh request.
- Platform service request status changes now use a tenant-aware React Query mutation; successful updates invalidate the keyed service request list and expose pending/error state.
- Platform payment evidence approval, rejection, and reversal now use a tenant-aware React Query mutation with pending/error state and payment-list invalidation. Payment evidence submission remains on the generic platform mutation path for a later pass.
- Refund approval and rejection now use a React Query mutation with pending/error state and refund-list invalidation. Refund request submission remains on the generic platform mutation path for a later pass.
- Quote creation and status handoff now use a React Query mutation with pending/error state and quote-list invalidation. The create form resets only after a successful save.
- Pricing proposals and approval/rejection decisions now use a React Query mutation with pending/error state and pricing-list invalidation. The proposal form resets only after a successful save.
- Platform subscription creation and status changes now use a React Query mutation with pending/error state and subscription-list invalidation. The create form resets only after a successful save.
- Institution creation, institution access updates, school-admin invitations, and institution-scoped subscription actions now use a React Query mutation with pending/error state and platform-page invalidation. Invite tokens still produce the existing activation link.
- Platform refund requests now submit through a React Query mutation with pending/error state and refund-list invalidation. The request form resets only after a successful submission.
- Platform payment evidence submission now uses a React Query mutation with pending/error state and payment-list invalidation. The submission form resets only after success; finance decisions remain on their dedicated decision mutation.
- Platform operator creation and deactivation now use a React Query mutation with pending/error state and paged operator-list invalidation. The create dialog closes only after success.
- Support grant requests, approvals, rejections, and revocations now use a React Query mutation with pending/error state and grant-list invalidation. Selected grant metadata loads through a keyed query with loading, retry, and error states; request form reset waits for success.
- Website content search/filter results, approved media paths, and selected entry revisions now use React Query queries; search is debounced at 300 ms. Create, save, publish/hide, and revision restore use a mutation that invalidates content and revision queries, preserving unsaved-change checks and resetting the create editor only after success.
- Customer Operations onboarding, custom service, and agreement lists now load through a shared React Query query with retry/refresh state. Tracking changes, service requests/lifecycle transitions, and agreement creation/issuance use a mutation with list invalidation; secure PDF downloads remain imperative.
- Mobile password reset code requests and verification now use React Query mutations. Existing privacy-safe request copy, verification messaging, and pending-state button behavior remain in place.
- Mobile school sign-in now exchanges credentials through a React Query mutation. Role validation and secure session persistence still run in the existing sequence after the response succeeds.
- The mobile landing institution directory now uses a page- and debounced-search-scoped React Query key, with query loading/error/retry state and cached page navigation.
- Public Android distribution status now uses a lazily enabled React Query query when the download section nears the viewport, with cached status and retry behavior.
- API organization started without changing route handlers or database/mobile contracts: Prisma and object storage providers now live behind `CoreModule`, and `PublicController` is registered through `PublicModule` under `src/modules/public/`.
- School and platform authentication controllers, services, and guards now live under `src/modules/auth/` and are registered/exported by `AuthModule`; consuming controllers now import guards from that feature directory.
- Academic section and class council controllers now live under `src/modules/school/academic/` and are registered by `AcademicModule`; endpoint decorators and database operations were not changed.
- Result workflow and report issuance controllers now live under `src/modules/school/results/` and are registered by `ResultsModule`; route decorators and database operations were not changed.
- School workspace and institution export controllers now live under `src/modules/school/workspace/` and are registered by `WorkspaceModule`; route decorators and storage/database behavior were not changed.
- Platform operations now live under `src/modules/platform/` and are registered by `PlatformModule`; route decorators and operation behavior were not changed. Domain-service extraction remains a separate follow-up inside the API organization slice.
- Mobile API endpoints now live under `src/modules/school/mobile/` and are registered by `MobileModule`; the mobile app, endpoint decorators, and contracts were not changed.
- The mobile role navigation slice is marked complete against the agreed role-frequency ordering: high-frequency destinations occupy the tabs and less frequent destinations remain in More. Usage telemetry can refine the order later without blocking the implemented slice.
- The school workspace table audit found that routed live data tables use `.module-table-wrap` and receive responsive card labels. Remaining direct table markup is in the older `WorkspaceSection`, which has no call site in the current dashboard route; slice 7 remains partial for dialog-flow review.
- The shared React Query providers are now present in mobile, school, and platform admin. Admin and school package dependencies are recorded in their manifests and the workspace lockfile; remaining request flows are tracked as partial work in slice 2.
- `pnpm --filter @academy/mobile typecheck` passed after the latest mobile changes; run the broader relevant app checks before closing this implementation pass.
