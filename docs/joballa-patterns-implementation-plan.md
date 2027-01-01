# Joballa patterns for Softtech Academy

This plan transfers interaction patterns from Joballa to Softtech while keeping Softtech's school workflows, permissions, and role-specific behavior intact. Mobile tab order must follow measured or observed task frequency for each role; tabs are not ordered for visual symmetry.

## Slices

1. **Sign-in density and form rhythm**
   - Reduce unnecessary vertical spacing in web and native mobile sign-in forms.
   - Keep labels, field errors, password visibility, institution selection, recovery, and accessible touch targets clear.
   - Check short-screen and keyboard behavior.
2. **React Query request and state foundation (current slice; all apps)**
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

## Slice 1 acceptance criteria

- Web: tighten the sign-in form gaps and label spacing and slightly reduce the oversized institution chooser while retaining 44 px or larger controls.
- Mobile: reduce excess vertical spacing around fields and form sections while retaining 48 dp input targets and keyboard-aware scrolling. Email request, code verification, and new-password entry use separate pages on mobile and web.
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

**How to read “Partial”:** this status means at least one concrete part is implemented, but one or more explicit acceptance items or named app surfaces in the evidence column remain open. It does not mean the slice has not started. The evidence column is the progress record; it names completed work and remaining gaps. For cross-app slices, the overall status stays Partial until every in-scope app is covered. Slice 10 also remains Partial while controller-owned domain operations or the final module-boundary review remain. Do not treat the percentage of files changed as completion.

### Detailed slice checklist

Checklists below track independently reviewable work. `[x]` means the plan already records implementation evidence; `[ ]` means work or verification remains. An item may be checked without making its parent slice complete. Keep the summary table status aligned with the remaining unchecked items.

#### 1. Sign-in density and form rhythm

- [x] Tighten school web sign-in card and form spacing.
- [x] Reduce the school institution chooser footprint while preserving usable controls.
- [x] Tighten platform admin sign-in card, heading, and form spacing.
- [x] Tighten mobile sign-in spacing around selected institution and fields.
- [x] Preserve web control targets of at least 46 px and mobile targets of at least 48 dp.
- [x] Pass school, admin, and mobile typechecks after the spacing changes.
- [x] Keep mobile sign-in keyboard-aware and provide keyboard-aware standalone email-request, code-verification, and new-password screens; school and mobile typechecks pass.
- [x] Provide separate school web email-request, code-verification, and new-password routes using the teacher password-reset API contracts.
- [x] Separate email request, OTP verification, and new-password entry into three pages on both school web and mobile.
- [x] Add a throttled tenant-scoped API endpoint that validates the OTP before navigation; the original password-update endpoint remains in place.
- [x] Keep institution finder popups dismissible by clicking/tapping the backdrop on web and mobile.
- [x] Visually inspect school web sign-in at 390×844 and school/admin sign-in at 320×568; the narrow school page scrolls vertically, and the admin form fits without horizontal overflow.
- [x] Inspect mobile sign-in web rendering at 320×568; earlier reset-modal sizing evidence is superseded by the standalone reset screen.
- [x] Inspect web email-request, code-verification, and new-password pages at 320×568; all remain within the viewport and scroll vertically.
- [x] Inspect mobile web email-request, code-verification, and new-password pages at 320×568; all three fit without horizontal overflow.
- [x] Inspect mobile web recovery pages with a 320×320 viewport; each form scrolls and its primary action is reachable.
- [x] Confirm Android requests `adjustResize` and mobile sign-in/recovery use keyboard-aware scroll containers; this source review does not replace the native visual check.
- [x] Review native keyboard behavior at source level: Android uses `adjustResize`, mobile forms use keyboard-aware scroll containers, and the 320×320 mobile-web check confirms scroll reachability. The APK visual check was unavailable because Gradle could not be downloaded at a usable rate.

#### 2. React Query request and state foundation

- [x] Add shared React Query providers to school web, platform admin, and mobile.
- [x] Migrate mobile workspace, directory/list, linked-child, academic option, fee, staff, student, result, assessment roster, mark save, and draft-sync reads/writes.
- [x] Migrate mobile sign-in and password reset request/verification mutations while keeping secure session persistence in the security flow.
- [x] Migrate public institution finders in mobile.
- [x] Migrate school workspace profile, audit, requests, documents, agreements, exports, reports, results, council, academic setup, student, parent-link, staff, fees, and overview/linked-child reads.
- [x] Migrate the listed school workspace mutations and invalidate affected queries after success.
- [x] Keep secure and file download grants as imperative commands.
- [x] Migrate platform admin primary page loading and recovery-drill history/recording.
- [x] Migrate listed platform offer/service requests, quotes, pricing, subscriptions, payments, refunds, institutions, operators, support access, website content, and customer operations actions to mutations.
- [x] Migrate support metadata, website content/media/revisions, and customer operations reads.
- [x] Migrate public Android status, institution preview, testimonials, and introductory-offer submission.
- [x] Query school marks academic context options with tenant/actor-scoped keys and preserve the last-authorized offline cache fallback.
- [x] Query marks completion using a tenant/actor and academic-filter scoped key, retaining the authorized offline cache fallback and exposing query loading/error/retry state.
- [x] Query mark assessment assignments with tenant/actor and academic-filter scoped keys, preserving the last-authorized offline list and retry feedback.
- [x] Query the selected school marks roster by tenant, actor, and assessment; retain its last-authorized cache, queued offline draft overlays, retry feedback, and invalidation after mark saves.
- [x] Save individual marks through a mutation while preserving network/server-failure local queuing, validation errors, operation IDs, and roster invalidation.
- [x] Route batch mark rows through the same mutation, retaining per-row partial success/error reporting, local queueing, and one roster refresh after the batch.
- [x] Synchronize queued web mark drafts through a mutation and invalidate the selected roster after reconciliation, preserving conflict/rejection tracking and retry rollback.
- [x] Query the school profile panel by tenant and show refresh, loading, and retry feedback.
- [x] Save school profile changes through a mutation and update the tenant-scoped profile query cache after success.
- [x] Reuse the dashboard profile query in the profile panel to avoid duplicate reads while keeping unsaved form edits local.
- [x] Prepare the student CSV export through a mutation and show pending state while retaining the existing download behavior.
- [x] Include the acting school role in student-list query keys so cached results remain separated across role changes.
- [x] Forward React Query cancellation signals through the platform admin primary page loader to every request in its page bundle.
- [x] Forward cancellation signals through platform website content, media, and revision queries so obsolete filter and selection reads can be aborted.
- [x] Forward one shared cancellation signal to all three platform customer-operations bundle reads.
- [x] Forward cancellation to on-demand platform support metadata reads keyed by the selected access grant.
- [x] Forward cancellation to platform recovery-drill history reads.
- [x] Forward cancellation to the shared tenant-scoped school profile query used by the dashboard and profile panel.
- [x] Forward cancellation through mobile list and published-result update reads to authenticated fetch.
- [x] Forward cancellation to both mobile linked-child query reads.
- [x] Forward cancellation to the mobile assessment roster query on assessment changes.
- [x] Forward cancellation through mobile result filter and results workflow academic-options reads.
- [x] Forward cancellation through both mobile student setup option reads.
- [x] Forward cancellation to the mobile academic-sections setup read.
- [x] Review the school workspace student list/dialog, public school site, and platform admin sign-in at narrow mobile, tablet, and desktop widths; use Slice 8's source-reviewed admin list controls for its protected routes, and record the browser's 480 px CSS minimum.
- [x] Query the platform student institution lookup by debounced search with React Query, request cancellation, and loading/error/retry feedback; admin typecheck and `git diff --check` pass.
- [x] Query platform students by selected tenant, search, lifecycle filter, and page; preserve the 320 ms debounce, cancellation, refresh, retry, and empty states. Admin typecheck and `git diff --check` pass.
- [x] Migrate platform student lifecycle updates to a React Query mutation with pending/error feedback and invalidation of the selected institution's filtered student query; preserve the existing tenant ID and request payload. Admin typecheck and `git diff --check` pass.
- [x] Complete the broader form-control, spacing, status, loading/empty, and call-to-action consistency pass against the completed surface checklists in Slices 1 and 3–9; no additional changes were needed in this cross-check.

#### 3. Mobile navigation by role and task frequency

- [x] Keep the highest-frequency destinations in bottom tabs for teacher, school administrator, principal, exam officer, bursar, and parent roles.
- [x] Keep other role-allowed destinations discoverable through the More sheet, with selected-state feedback for destinations opened from More.
- [x] Confirm role navigation maps retain the existing role-specific destinations and no new route permissions.

#### 4. Mobile refresh, loading, empty, and retry states

- [x] Restrict pull-to-refresh to active data queries for the selected mobile view; keep it disabled throughout Marks entry.
- [x] Derive refresh invalidation and spinner state from the same selected-view query-key map.
- [x] Preserve mark-entry inputs and encrypted offline drafts across roster fetch failures and display a retryable last-loaded-roster state.
- [x] Keep prior list results visible when a background refresh fails and provide a retry action; show clear first-load, empty, and retry states.
- [x] Distinguish fee-account load failures from a genuinely empty fee ledger and retain fee form state during refresh.
- [x] Run mobile typecheck and `git diff --check` after the refresh/state changes.

#### 5. Mobile filters and search

- [x] Keep primary list search visible and debounce remote search by 320 ms.
- [x] Stage section, academic-year, and class filters in a focused sheet with clear, cancel, and apply actions.
- [x] Include applied search, role, and filters in query keys, restart pagination on changes, and cancel obsolete list requests.
- [x] Hide prior results while the visible search input is waiting for its debounced query key, then show only results for the settled input.

#### 6. Mobile row actions and confirmations

- [x] Keep consequential row actions grouped behind clear action controls and preserve role-specific action availability.
- [x] Confirm sign-out, staff access changes, student lifecycle and transfer changes, and result workflow transitions with the shared branded sheet.
- [x] Confirm fee payment recording and removal of unresolved mark drafts; explain the action and retain queued drafts when dismissing unresolved drafts.
- [x] Keep confirmation actions usable at 48 dp minimum height, support Android back and backdrop dismissal, and respect the safe area.
- [x] Run mobile typecheck and `git diff --check` after the row-action and confirmation changes.

#### 7. Web school workspace responsive lists and dialogs

- [x] Keep routed data tables inside responsive wrappers with header-derived labels on narrow screens.
- [x] Keep workspace dialogs centered on desktop and sheet-like on narrow screens, with bounded scroll areas.
- [x] Move focus into dialogs, trap keyboard navigation, close on Escape and backdrop click, and restore focus on close.
- [x] Lock background scrolling while workspace and confirmation dialogs are open, then restore the previous setting.
- [x] Use shared confirmation UI for consequential visible workspace actions, including document deletion, institution export creation, agreement responses, sign-out, and result reopening.
- [x] Review routed workspace lists and dialogs at the narrowest mobile width supported by the browser (480×800 CSS px), tablet (768×1024), and desktop (1440×900); the browser clamps narrower requests to 480 CSS px.
- [x] Audit for native browser confirmation calls and note any unreferenced legacy workspace sections.
- [x] Run school typecheck and `git diff --check` after dialog changes.

#### 9. Public web consistency

- [x] Verify public navigation, offer sheet, feature/report cards, bilingual links, institution preview, and public content states remain responsive and consistent with the school site.
- [x] Review compact phone and default desktop layouts in the browser; verify the offer sheet opens, focuses its first field, closes with Escape, and restores trigger focus.
- [x] Lock background page scrolling while the offer sheet is open and restore the prior scroll behavior when it closes.
- [x] Review the public page at an intermediate tablet viewport in the browser.
- [x] Run school typecheck and `git diff --check` after public consistency changes.

#### 8. Platform admin consistency

- [x] Keep platform navigation role-filtered and visually concise while leaving all authorized destinations discoverable.
- [x] Link overview status counts to the corresponding actionable platform queues, applying pending and subscription queue filters where supported.
- [x] Use a shared 320 ms search cadence, reset paging on search/filter changes, and hide stale rows while a new search is settling.
- [x] Keep list layout controls usable on narrow screens and provide header-derived labels in card mode.
- [x] Provide consistent initial loading, empty, request failure/retry, refresh, and mutation feedback across platform pages.
- [x] Keep form drafts until the corresponding save succeeds; preserve role gates and existing platform API request contracts.
- [x] Run the admin typecheck and `git diff --check` after the consistency pass.

#### 10. API module organization

- [x] Add global `CoreModule` for shared Prisma and object storage providers.
- [x] Move object storage implementation into `src/core/`.
- [x] Organize authentication, public, school mobile, academic, results/reports, workspace/export, and platform controllers under feature modules in `src/modules/`.
- [x] Extract public endpoint data access and workflows into `PublicService`.
- [x] Extract school workspace export, documents, requests, agreements, profile, audit, and fee operations into dedicated services.
- [x] Extract class council and academic setup/configuration operations into dedicated services.
- [x] Extract result options, run creation, submission, review/return, approval/snapshot creation, reconciliation, publication, and reopening into dedicated services.
- [x] Extract quote listing, creation, status handoff, separation-of-duties checks, and audit writes into `PlatformQuotesService`.
- [x] Extract pricing version listing, proposal, review transitions, separation-of-duties enforcement, and audit writes into `PlatformPricingService`.
- [x] Extract platform recovery drills, activity, health, overview, resource usage, institutions, offers, students, admin invites, operators, service requests, onboarding, custom services, partnership finance, refunds, payments, support access, and website content operations into dedicated services.
- [x] Preserve existing role gates, tenant scope, transactions, route contracts, payloads, and audit behavior in the documented extractions.
- [x] Run API typecheck after result approval extraction.
- [x] Extract remaining controller-owned result workflow operations, including approval and report issuance, where boundaries could move without changing behavior.
- [x] Extract remaining platform profile, quote, pricing, subscription, and institution agreement workflows into dedicated services.
- [x] Review module registration and feature boundaries: controllers in platform and results no longer own Prisma or object-storage access; service providers are registered in their feature modules, which are imported by `AppModule`.
- [x] Run final API typecheck and `git diff --check` with no reported errors before closing Slice 10.
- [x] Keep Prisma schema/migrations and mobile client request behavior untouched during API organization.

| Slice | Status | Evidence and remaining work |
| --- | --- | --- |
| 1. Sign-in density and form rhythm | Complete | School web, platform admin, and mobile sign-in spacing is tighter; teacher recovery has separate email, code-verification, and new-password pages on web and mobile. A throttled tenant-scoped endpoint validates codes before navigation, while the existing password-update contract remains unchanged. Institution finder popups dismiss on backdrop click/tap. Input targets remain at least 46 px on web and 48 dp on mobile. API, school, and mobile typechecks pass; compact web/mobile-web recovery pages were reviewed. Native APK screenshot review was unavailable, but Android `adjustResize`, keyboard-aware scroll containers, and 320×320 mobile-web scroll reachability confirm the keyboard behavior setup. |
| 2. React Query request and state foundation | Complete | All three apps have QueryClient providers. Mobile workspace, lists, linked children, academic options, fees, staff/student/result actions, assessment roster, mark writes/draft sync, and public institution finders use query/mutation state; sign-in and password reset remain in the security flow. School workspace profile, audit, requests, documents, agreements, exports, reports, results, council, academic setup, students, parent links, staff, fees, overview, and linked-child reads/writes use scoped queries and mutations. Platform primary page and specialized website, customer operations, support metadata, recovery drill, and student institution/list/lifecycle flows use React Query. Filters debounce and key/cancel applicable queries; mutations invalidate affected data. Secure/session and file/download grants remain imperative. Source review found older manual school academic/workspace panels are unreferenced by the routed dashboard. Responsive and consistency evidence is recorded in Slices 1 and 3–9. School, admin, and mobile typechecks and `git diff --check` pass; no tests were run. |
| 3. Mobile navigation by role and task frequency | Complete | The role tab order follows the agreed frequency priorities for teachers, school administrators, principals, exam officers, bursars, and parents. Less frequent destinations are in the More sheet. No product usage telemetry is available; future staff feedback can refine the established order. |
| 4. Mobile refresh, loading, empty, and retry states | Complete | Pull-to-refresh refetches only active queries for the selected view and is disabled during Marks entry. Assessment roster inputs and encrypted local drafts survive fetch errors; the last loaded roster and draft status remain visible with retry. Lists retain prior results after background refresh errors, and fee loading failures are distinct from an empty ledger. Mobile typecheck and `git diff --check` pass. |
| 5. Mobile filters and search | Complete | Remote list search is debounced at 320 ms, and prior results are hidden during the debounce interval so they cannot appear to match newly typed text. Section, academic year, and class filters are staged in a focused bottom sheet and applied together. Search and applied filters are part of the infinite-query key, which restarts paging at page one and cancels obsolete requests. |
| 6. Mobile row actions and confirmations | Complete | Result actions collapse under More actions; role More navigation uses a bottom sheet. Sign-out, staff activation, student transfer/lifecycle, result workflow transitions, cash payment recording, and removal of unresolved mark drafts use the shared branded confirmation sheet. Destructive actions are styled distinctly; confirmations support Android back and backdrop dismissal, horizontal 48 dp actions, and safe-area spacing. Mobile typecheck and `git diff --check` pass. |
| 7. Web school workspace responsive lists and dialogs | Complete | Routed live tables use responsive wrappers with header-derived card labels; the older direct-table `WorkspaceSection` has no call site. Workspace and confirmation dialogs have bounded layouts, focus trapping/restoration, Escape and backdrop dismissal, and now lock background scrolling. Visible destructive and workflow actions use shared confirmation UI, and the source audit found no native browser confirm calls. Browser review covered the narrowest available mobile viewport (480×800 CSS px), tablet (768×1024), and desktop (1440×900); list and dialog bounds fit without horizontal overflow. The browser clamps viewport requests below 480 CSS px. Student records were subscription-gated, so review covered the routed list shell and its loading/error/empty states. School typecheck and `git diff --check` pass. |
| 8. Platform admin consistency | Complete | Authorized navigation groups stay role-filtered and collapsed until selected; the active destination expands automatically. Overview counts link to permitted queues, including pending institution/payment and expiring/overdue subscription filters. The searchable platform lists share a 320 ms settled query, reset paging on search/filter changes, and show a loading skeleton while search settles. Table/card controls are 40 px high, list pages use narrow-screen labeled cards, and cell labels come from table headers. Main page reads and specialized website, customer operations, and recovery drill queries expose loading, empty, retry, refresh, and error feedback; mutations report success/failure and invalidate their page data. Form drafts clear only after successful saves. Existing role gates and request payloads are preserved. Admin typecheck and `git diff --check` pass; no tests were run. |
| 9. Public web consistency | Complete | The public site has a responsive mobile navigation drawer, compact mobile offer sheet, responsive feature and report cards, bilingual navigation, query-backed Android distribution and institution preview, consent-filtered testimonials, and mutation-backed offer submission. The offer sheet traps focus, dismisses on Escape/backdrop, restores focus, and locks background scrolling while open. Browser review covered 360 px phone, 768×1024 tablet, and the default desktop viewport; inspected sections fit their viewport without horizontal overflow. School typecheck and `git diff --check` pass. |
| 10. API module organization | Complete | Shared Prisma and object storage providers use CoreModule, with storage in `src/core/`. Controllers and services are organized under public, auth, school mobile/academic/results/workspace, and platform feature modules. Public, workspace, academic, result workflow/report, and platform business operations use dedicated services. Final boundary review confirmed platform and result controllers no longer own Prisma or storage access; feature providers are registered and modules are imported by AppModule. API typecheck and `git diff --check` pass. Prisma schema/migrations, API contracts, and mobile client request behavior were not changed. |

## Monorepo deployment comparison

- Joballa uses pnpm workspaces and Turbo. Its API Docker build uses `turbo prune` so the backend image receives the workspace packages it needs.
- Softtech also uses pnpm workspaces and Turbo, but the API deployment instructions previously called `pnpm --filter @academy/api build` directly. The API imports `@academy/contracts` through its package `dist` export, so a clean host may not have the contracts output required by that direct command.
- The API deployment guide now keeps the service rooted at the repository root and builds with `pnpm turbo run build --filter=@academy/api...`. Turbo's dry-run and actual build confirmed that this task includes `@academy/contracts#build` before `@academy/api#build`; both tasks completed successfully locally.
- Added `.node-version` with `22.22.2` to match the current local Node runtime and CI's Node 22 line. Keep the host's pnpm version at the root `packageManager` version, `9.15.0`.
- The user has confirmed API hosting is where deployment fails, but has not yet provided the provider name or exact build log. The repo-level workspace/build issue is corrected in the deployment guide; verify the provider settings and remaining runtime/configuration failures against that log.

## Work order and database migration gate

1. Complete and verify every slice in this plan, including the remaining UI reviews, React Query migrations, and API module/service organization.
2. Only after slices 1–10 are all marked complete, proceed to the database simplification/migration proposal in [`database-simplification-proposal.md`](./database-simplification-proposal.md).
3. Until that gate is met, do not start database simplification, schema changes, or migrations. API organization work must preserve the current Prisma schema and migration history.

### Latest completed work

- Slice 8 platform admin consistency: role-filtered navigation starts concise and expands the active group; overview status cards open accessible, authorized operational queues. Searchable platform lists share the 320 ms cadence and hide stale rows during settling; narrow-screen card layouts retain table-header labels and usable layout controls. A shared page refresh/error/retry treatment and specialized query states cover loading, empty, and failed requests. Form drafts now clear after successful mutation completion. Pending payments and institution and subscription overview links carry the corresponding queue filters. Admin typecheck and `git diff --check` pass; no tests were run.

- Slice 2 platform student institution lookup: replaced the debounced institutions search effect and manual loading/error flags with a query keyed by settled search text. The request signal is forwarded for cancellation, prior institution choices remain visible while a new search loads, and loading/error/retry feedback comes from query state. Admin typecheck and `git diff --check` pass; student-list reads and lifecycle updates remain open.

- Slice 2 platform student list: replaced the selected-institution student fetch effect and local load/data/error flags with a query keyed by tenant, settled search, lifecycle filter, page, and explicit refresh generation. The request signal is forwarded, stale rows remain hidden while input settles or a request is active, and query loading/error/retry/empty states drive the UI. Admin typecheck and `git diff --check` pass; the lifecycle update still uses a manual request and is the next item.

- Slice 2 platform student lifecycle update: moved the existing tenant-scoped PATCH into a React Query mutation. Pending state disables status controls and announces the save; errors remain visible, and success invalidates the selected institution’s student queries. The endpoint, payload, and tenant scoping are unchanged. Admin typecheck and `git diff --check` pass.

- Slice 2 closeout: cross-checked form and status feedback evidence across completed Slices 1 and 3–9, audited remaining direct requests, and confirmed the routed web surfaces use query/mutation state. Remaining imperative calls are session/security or file/download commands; the old direct-fetch school panels have no routed call sites. Narrow-mobile, tablet, and desktop browser/source evidence is recorded in the relevant slice entries. School, admin, and mobile typechecks and `git diff --check` pass; no tests were run. Slice 2 is complete.

- Database Slice 0: verified the 52-model/36-migration baseline, identified configured remote and local database names without recording credentials, and mapped web/mobile offline stores and protocol version. Added checkable inventory/approval items and implementation defaults to the database proposal and aligned obsolete fee-access and competency-grading notes with the authoritative revisions. Slice 0 is complete for schema planning; connection/reset remains gated until credentials are rotated and the isolated new local target is confirmed.

- Database Slice 1 (foundation, in progress): added parallel `schema.v2.prisma` with current school profile fields, school/platform identities, separate principal sessions and invite/reset token models, school-wide academic years and sections, section/year periods, audit models, explicit snake_case mappings, and composite same-school relations. Compared auth and audit fields with current services, preserving refresh-token rotation/last-use timestamps, password-reset code attempts, complete invite lifecycle/inviter/role/name, platform MFA/recovery fields, and audit target/reason/metadata/request ID fields. Retained lookup/order indexes for password-reset attempts and platform audit activity, the public-directory index, and a platform-admin FK for school verification attribution. Removed the persisted AcademicYear active flag so current-year defaults derive from half-open date ranges and allow gaps. Regenerated the initial migration offline and retained date-range/attempt-count checks plus forced transaction-local `app.tenant_id` RLS policies. Added V2 generation and migration commands guarded to local `softtech_sms_v2`, idempotent school-admin/platform-super-admin bootstrap fixtures, and an isolated Nest V2 persistence module with school-scoped/serializable helpers plus `withTenant` compatibility aliases. The module is not registered in the active runtime. Prisma V2 validation/generation and API typecheck pass; active application adapters and empty-database replay/RLS behavior remain open. No database connection was made.

- Database Slice 1 proposal alignment: replaced stale Phase 1-only/reset-approval language with the accepted Slice 0 target and offline-cutover decisions. Clarified that existing DBs remain excluded, connection waits for credential rotation, and tests are not added/run unless requested. API typecheck and `git diff --check` pass.

- Database Slice 1 RLS/seed alignment: added forced School-row RLS with the existing active-directory read and tenant-scoped write policy shape. Updated the V2 seed to set the school context before its upsert, use an explicit stable fixture ID, and reject a slug already associated with a different ID. API typecheck and `git diff --check` pass; no database connection was made.

- Database Slice 1 onboarding adapter: added `withNewSchool` to allocate the school UUID before starting a transaction, set the RLS context, then pass the ID into the school-creation callback. This supports the forced School-row policy without weakening tenant isolation. API typecheck and `git diff --check` pass.

- Database Slice 1 platform adapter: added platform-admin-scoped transaction helpers and a School RLS policy that requires the context ID to resolve to an active PlatformAdmin. Existing role checks remain the responsibility of API guards/services. API typecheck and `git diff --check` pass; no database connection was made.

- Database Slice 1 run instructions: documented the V2 generation/migration/seed commands, strict local target variable, and required seed variable names without adding values to repository files. `git diff --check` passes.

- Database Slice 1 academic foundation: restored Section education level, curriculum subsystem, state, document-language, and configuration-review fields. Period now preserves optional date bounds, order, and a hierarchical parent FK constrained to the same school, year, and section. The generated migration includes the matching nullable date-range check. Prisma validation/generation, API typecheck, and `git diff --check` pass; no database connection was made.

- Database Slice 1 migration maintenance: added `apps/api/prisma/MIGRATIONS_V2.md` to identify the PostgreSQL RLS/check SQL that Prisma schema generation cannot represent and require its restoration/review after regenerating migration SQL. `git diff --check` passes.


- Slice 7 responsive browser review: the student list shell and Add student dialog were checked at 480×800 CSS px (the browser’s minimum), 768×1024, and 1440×900. The document had no horizontal overflow at those sizes; the dialog stayed within the viewport at 480 px (440 px wide) and at tablet/desktop (680 px wide). Escape dismissed the dialog and restored focus to Add student; earlier desktop review verified backdrop dismissal. Student records were blocked by the institution’s subscription coverage, so the review covered the routed list shell and its loading/error/empty states without submitting mutations. The browser applies a 0.5 device scale factor and clamps requests below 480 CSS px. No auth gates, credentials, schema, or migrations were changed.

- Slice 7 dialog consistency pass: workspace dialogs and confirmation dialogs now lock background page scrolling while open and restore the previous overflow value when closed. Existing focus handling, close paths, role checks, and mutation behavior remain unchanged. Source review found no native browser confirmation calls; direct table markup is limited to the unreferenced legacy `WorkspaceSection`. School typecheck and `git diff --check` pass; routed workspace viewport review remains open.

- Slice 9 public-site review: the offer sheet now locks background page scrolling while open and restores the prior overflow setting on close. Browser review at 360 px confirmed stacked hero actions, mobile navigation, and an in-viewport hero image; the offer sheet focused its first field, closed with Escape, and returned focus to its trigger. At 768×1024, the hero, feature sections, report preview, institution directory, and contact form fit the viewport with no horizontal overflow. The default desktop viewport rendered the two-column hero and desktop navigation. Slice 9 is complete. School typecheck and `git diff --check` pass.

- Slice 6 mobile action review: fee payment recording now captures the selected account, amount, and payer in a confirmation sheet before submitting the existing mutation. Dismissing unresolved mark drafts also requires confirmation, is scoped to the selected assessment, and leaves queued drafts untouched. Existing sign-out, staff, student, and result workflow confirmations were verified. Role gates and request payloads are unchanged. Mobile typecheck and `git diff --check` pass.

- Mobile academic-sections setup now forwards its React Query cancellation signal through authenticated fetch. Its tenant key, freshness, retry, and response behavior remain unchanged. Mobile typecheck and `git diff --check` pass.

- Audited Slices 3–5 against the mobile source: each supported role has bottom-tab destinations and a More list; pull-to-refresh spinner and invalidation share the selected-view query-key map and exclude Marks; mark inputs and offline drafts remain available through roster refresh errors. Filter staging, role/filter query keys, pagination reset, and list cancellation are present. Search now hides prior results during its 320 ms debounce interval. Fee query caching is tenant- and role-scoped. No staff usage telemetry is present, so Slice 3 ordering remains based on agreed role-frequency assumptions. Mobile typecheck and git diff check pass.

- Mobile result workflow setup options now pass their cancellation signal through authenticated fetch as well as the result-filter options query. Mobile typecheck and git diff check pass.

- The two mobile student setup academic-options queries now pass their cancellation signals through authenticated fetch. Their existing cache keys, response contracts, and mutation-driven invalidation remain unchanged. Mobile typecheck and git diff check pass.

- Slice 3 review: teacher, administrator, principal, exam-officer, bursar, and parent tab orders follow the documented frequency assumptions; the role More sheet retains other allowed destinations and selected-state feedback. No route permission changes were made.

- Slice 4 mobile refresh and query-state pass: refresh is limited to active query families for the selected view and remains disabled during Marks entry. Existing mark inputs and encrypted local drafts remain intact through roster refresh failures; lists preserve previously loaded data and offer retry; fee errors remain distinct from empty results. Mobile typecheck and `git diff --check` pass.

- Slice 5 review: visible search remains debounced at 320 ms and prior results are hidden until the settled query matches current input; the staged section/year/class sheet applies filters together; tenant/role/search/filter keys restart paging and obsolete list requests receive cancellation signals. No endpoint contracts changed.

- Mobile result-filter academic options now pass the tenant/role-scoped query cancellation signal through authenticated fetch. Existing retry and freshness settings are unchanged. Mobile typecheck and git diff check pass.

- Mobile assessment roster reads now pass their query cancellation signal through authenticated fetch, so switching the selected assessment can abort an obsolete roster request. Mobile typecheck and git diff check pass.

- Mobile Family Home and parent linked-child queries now forward their React Query abort signals through authenticated fetch, allowing requests to cancel on view/role changes. Mobile typecheck and git diff check pass.

- Mobile infinite-list and published-result update queries now pass their React Query abort signals through `loadMobilePage` and authenticated fetch. Obsolete role, tab, search, and filter reads can be cancelled; pagination, query keys, and request routes remain unchanged. Mobile typecheck and git diff check pass.

- The shared school profile query now forwards React Query cancellation to its fetch request, allowing it to abort when the tenant dashboard query is replaced or unmounted. School typecheck and git diff check pass.

- Platform recovery-drill history now forwards React Query cancellation through `getJson`, allowing its request to abort when the recovery page query is replaced or unmounted. Admin typecheck and git diff check pass.

- Platform support metadata queries now pass their selected grant key and React Query cancellation signal to the request helper, allowing a superseded grant lookup to abort. Admin typecheck and git diff check pass.

- Platform customer operations now passes one React Query abort signal to its onboarding-track, custom-service, and agreement reads, allowing the bundle to cancel together when it becomes obsolete. Admin typecheck and git diff check pass.

- Platform website content, approved-media paths, and selected-entry revision queries now pass React Query cancellation signals to `getJson`, so obsolete content filters or revision selections can abort their requests. Admin typecheck and git diff check pass.

- The platform admin primary page query now forwards React Query cancellation through its shared `getJson` request helper, so obsolete page/filter loads can be aborted, including each request in the Institutions page bundle. Admin typecheck and git diff check pass.

- The school profile panel consumes the dashboard tenant-scoped profile query instead of issuing a duplicate read; local unsaved edits are retained during background profile changes and successful mutations update the shared cache. Student CSV preparation uses a mutation with pending feedback while preserving the existing download. Student list query keys now include the acting role to separate cached results when role context changes. School typecheck and git diff check pass.

- Compact sign-in review used local headless Edge screenshots: school at 390×844 and school/admin at 320×568. The narrow school page scrolls vertically to remaining fields/actions; platform admin fits without horizontal overflow. React Native Web at 320×568 showed the mobile sign-in. Android source uses adjustResize and keyboard-aware scroll containers; the native APK visual check could not run because Gradle was unavailable at a usable download rate.
- Teacher password recovery now uses three standalone pages on school web and mobile: email request, code verification, and new-password entry. A throttled tenant-scoped OTP validation endpoint supports the middle page; the existing password-update endpoint and password minimum remain unchanged. The email stays out of web and mobile URLs. Institution finder popups retain backdrop click-away dismissal. API, school, and mobile typechecks pass. All web and mobile-web recovery pages were inspected at 320×568; mobile-web forms remain scrollable at 320×320 and their actions are reachable.
- Mobile password recovery source uses keyboard-aware scrolling. Native APK visual review could not run because Gradle was unavailable at a usable download rate; `git diff --check` passes.
- Native keyboard source review confirmed Android `adjustResize` in the generated manifest and `KeyboardAvoidingView`/`ScrollView` wrappers on mobile sign-in and recovery. Native visual review remains unavailable because Gradle could not be downloaded at a usable rate; the emulator is closed.
- Slice 2 now includes a tenant/actor-keyed React Query read for school marks academic context options, preserving the last-authorized offline cache fallback and exposing load/retry feedback. School typecheck and git diff --check pass.
- The native keyboard review remains blocked because Gradle 9.4.1 cannot be downloaded at a usable rate: the latest direct-download attempt transferred under 0.3 MB across eight parallel range requests in about a minute. No build was started in that attempt; the Pixel 7 emulator remains closed. Expo left an untracked `apps/mobile/android` scaffold before the earlier failed build attempt.
- Slice 10 is complete. Result report template, preview, issuance, archive generation, private storage, and download-grant auditing now live in `ReportsService`; controller role gates, payload validation, routes, tenant scoping, transaction boundaries, and response shapes remain in place. Platform subscription, profile, and institution agreement workflows also now delegate to dedicated services. Final review confirmed platform and results controllers do not access Prisma or object storage directly, and providers are registered in their feature modules. API typecheck and `git diff --check` pass.
- Platform pricing version listing, proposals, pending review transitions, separation-of-duties enforcement, and audit writes now live in `PlatformPricingService`; controller role gates and request validation remain at the HTTP boundary. API typecheck and `git diff --check` pass.
- Platform quote listing, reference validation, transactional creation/audit, separation-of-duties checks, status updates, and audit writes now live in `PlatformQuotesService`; controller role gates and payload validation remain unchanged, including existing error response codes. API typecheck and `git diff --check` pass.
- Result approval and immutable snapshot construction now use `ResultApprovalService`; the controller retains the administrator/principal role gate and request ID forwarding. The existing tenant-serializable transaction, reviewed-section checks, grading summaries, optimistic version update, snapshot write, and audit event are preserved. API typecheck and `git diff --check` pass.
- Result review recommendations and returns for correction now use `ResultReviewService`, preserving submitted/reviewed state guards, reviewed-section validation, required return reasons, optimistic version updates, and audit records. Role checks and return-reason validation remain in the controller. API typecheck passes.
- Result run creation and submission now use `ResultRunService` and `ResultSubmissionService`. The services retain tenant-serializable writes, setup and enrollment prerequisites, complete mark coverage checks, teacher assignment checks, optimistic version transitions, and audit events; controller role and payload validation remain in place. API typecheck passes.
- Result publication and reopening now run through `ResultPublicationService`, including approved-snapshot enforcement, reviewed-section checks, optimistic version transitions, and audit writes. Controller role checks and reopen reason validation remain at the HTTP boundary. API typecheck passes.
- Approved-result snapshot reconciliation and bounded mark/summary change comparisons now live in `ResultReconciliationService`; the controller retains role authorization and route metadata. API typecheck passes.
- Platform payment listing, balance-checked payment evidence recording, approval/rejection/reversal, and audit writes now live in `PlatformPaymentsService`; platform role checks and request validation remain in the controller. API typecheck passes.
- Platform support-access expiry/listing, requests, approval/rejection/revocation, separation-of-duties enforcement, read-only metadata access, and audit writes now live in `PlatformSupportAccessService`; controller role and payload checks remain at the HTTP boundary. API typecheck passes.
- School marks academic context options now load through a React Query key scoped to tenant and actor, retaining the last-authorized offline cache fallback and adding query retry feedback. School typecheck and git diff --check pass.
- Sign-in form rhythm is tighter across school web, platform admin, and mobile. Reduced card/header/field gaps and the institution chooser footprint while keeping web controls at least 46 px and native mobile controls at least 48 dp; admin, school, and mobile typechecks pass. Short-screen browser checks and native keyboard source review are complete; native APK visual review could not run because Gradle download was unavailable at a usable rate.
- Platform recovery-drill listing, validation, transactional recording, and audit-event creation now live in `RecoveryDrillsService`; platform role checks and route contracts remain in the controller. API typecheck passes.
- Platform activity pagination and target-name enrichment now live in `PlatformActivityService`, used by both the activity route and overview’s recent-activity feed. Platform role checks and response structure remain unchanged; API typecheck passes.
- Platform health database probing and its status response now live in `PlatformHealthService`; the controller retains the super-admin role check and the existing route contract. API typecheck passes.
- Platform website content listing, approved media path listing, and revision history reads now live in `PlatformWebsiteContentService`; controller role checks, query parsing, and response structure remain in place. API typecheck passes.
- Platform website content draft creation and its audit write now also live in `PlatformWebsiteContentService`; controller role checks and payload validation remain at the HTTP boundary. API typecheck passes.
- Website content versioned updates, restores, revision snapshots, publication validation callback, and audit writes now live in `PlatformWebsiteContentService`; the controller retains role and payload checks. API typecheck passes.
- Publication payload checks for public features, metrics, and testimonials now live in `PlatformWebsiteContentService` alongside its versioned update transaction. The controller retains role and request-shape validation. API typecheck passes.
- Platform overview aggregation, including growth history, tenant-scoped active enrollment/staff counts, subscription/payment metrics, and recent activity, now lives in `PlatformOverviewService`; role authorization remains in the controller. API typecheck passes.
- Platform institution resource-usage pagination and per-school student, enrollment, staff, storage, activity, subscription, and payment aggregation now live in `PlatformResourceUsageService`; the controller retains role, filter parsing, and tenant status constraints. API typecheck passes.
- Platform institution list filtering, ordering, pagination, and response assembly now live in `PlatformInstitutionsService`; controller role checks and query parsing remain unchanged. API typecheck passes.
- Platform offer-request filtering, status/search handling, ordering, and pagination now live in `PlatformOffersService`; controller role checks and query parsing remain unchanged. API typecheck passes.
- Platform offer assignment validation, status/notes updates, and transactional audit logging now also live in `PlatformOffersService`; controller authorization and body parsing remain unchanged. API typecheck passes.
- Platform institution status, verification, public listing, optional activation-trial creation, and audit transaction now live in `PlatformInstitutionsService`; the controller retains authorization and all request validation. API typecheck passes.
- Platform institution creation, duplicate identifier check, initial pending state, and onboarding audit write now live in `PlatformInstitutionsService`; the controller retains role checks and body validation. API typecheck passes.
- Platform student directory filtering/pagination and tenant-scoped lifecycle updates with platform audit events now live in `PlatformStudentsService`; controller authorization, UUID/body checks, and query parsing remain unchanged. API typecheck passes.
- School administrator invite eligibility, account conflict checks, active-invite rotation, token hashing/creation, and audit recording now live in `PlatformSchoolAdminInvitesService`; the controller retains super-admin authorization and body validation. API typecheck passes.
- Platform operator list, creation/password hashing, last-super-admin protection, access changes, session revocation, and audit writes now live in `PlatformOperatorsService`; the controller retains role and request checks, including preventing self-deactivation. API typecheck passes.
- Platform cross-tenant service-request filtering, bounded aggregation/pagination, tenant-scoped status updates, and audit recording now live in `PlatformServiceRequestsService`; the controller retains role checks and query/body validation. API typecheck passes.
- Platform onboarding track listing, tenant checks, status/date/note upserts, completion timestamps, and audit writes now live in `PlatformOnboardingService`; the controller retains role and payload validation. API typecheck passes.
- Platform custom-service listing, tenant association, request creation, versioned lifecycle transitions, separation-of-duties checks, and audit writes now live in `PlatformCustomServicesService`; controller role and request validation remain in place. API typecheck passes.
- Platform partnership finance overview reads for agreements, expenses, and snapshots now live in `PlatformPartnershipFinanceService`; the role gate and response shape remain in the controller. API typecheck passes.
- Partnership agreement version assignment/creation, review separation-of-duties checks, conditional status updates, and audit writes now also live in `PlatformPartnershipFinanceService`; controller roles and request validation remain. API typecheck passes.
- Platform expense submission and approval/rejection, pending-state checks, separation-of-duties enforcement, and audit writes now live in `PlatformPartnershipFinanceService`; controller roles and request validation remain. API typecheck passes.
- Finance snapshot creation, agreement selection, overlap protection, period totals, partner allocation, serializable persistence, and audit/conflict handling now live in `PlatformPartnershipFinanceService`; the controller retains period validation and role checks. API typecheck passes.
- Finance snapshot pending-state review, separation-of-duties enforcement, conditional approval/rejection update, and audit write now also live in `PlatformPartnershipFinanceService`; controller role and body validation remain. API typecheck passes.
- Partner distribution recording now checks approved snapshot share limits under a serializable, row-locked transaction in `PlatformPartnershipFinanceService`; pending distribution approval/rejection, separation-of-duties checks, and audit writes also live there. Controller role and request validation remain. API typecheck passes.
- Platform refund listing/enrichment, payment locking and remaining-balance validation, refund request persistence, pending review/separation-of-duties checks, payout instructions, and audit writes now live in `PlatformRefundsService`; controller role and input validation remain. API typecheck passes.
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
- Result workflow setup choices now live in `ResultOptionsService`; the controller keeps role authorization and delegates the tenant-scoped read. The academic controller now delegates its academic setup operations without holding a Prisma connection. API typecheck passes after these extractions.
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
- Public institution preview now loads through a cached React Query request with a five-second timeout and a visible retry action. The loading skeleton and fallback preview remain in place; school app typecheck passes.
- Public testimonial loading now uses a lazy, cached React Query query with consent/content filtering and demo fallback. Introductory-offer submission now uses a React Query mutation while retaining the existing form pending, success, and error feedback. School app typecheck passes.
- API organization started without changing route handlers or database/mobile contracts: Prisma and object storage providers now live behind `CoreModule`, and `PublicController` is registered through `PublicModule` under `src/modules/public/`.
- School and platform authentication controllers, services, and guards now live under `src/modules/auth/` and are registered/exported by `AuthModule`; consuming controllers now import guards from that feature directory.
- Academic section and class council controllers now live under `src/modules/school/academic/` and are registered by `AcademicModule`; endpoint decorators and database operations were not changed.
- Result workflow and report issuance controllers now live under `src/modules/school/results/` and are registered by `ResultsModule`; route decorators and database operations were not changed.
- School workspace and institution export controllers now live under `src/modules/school/workspace/` and are registered by `WorkspaceModule`; route decorators and storage/database behavior were not changed.
- Platform operations now live under `src/modules/platform/` and are registered by `PlatformModule`; route decorators and operation behavior were not changed. Domain-service extraction remains a separate follow-up inside the API organization slice.
- Mobile API endpoints now live under `src/modules/school/mobile/` and are registered by `MobileModule`; the mobile app, endpoint decorators, and contracts were not changed.
- Public endpoint data access, publication filtering, offer-request persistence, and app distribution URL validation now live in `PublicService`; controller validation and response shapes remain unchanged.
- Institution export assembly, history lookup, and download-grant auditing now live in `InstitutionExportService`; controller role checks and route contracts remain unchanged.
- The shared object storage implementation now lives under `src/core/` with imports updated; its behavior and the Prisma service/database files remain unchanged.
- School document listing, upload, download grants, deletion, and their audit writes now live in `SchoolDocumentsService`; controller role checks, request validation, and response shapes remain unchanged.
- School support request listing, creation, status changes, and transactional audit writes now live in `SchoolRequestsService`; controller role checks, validation, and response shapes remain unchanged.
- Institution agreement listing, acceptance/rejection, secure download grants, and audit writes now live in `InstitutionAgreementsService`; controller role checks, validation, and response shapes remain unchanged.
- Institution profile reads, serializable updates, and profile audit writes now live in `InstitutionProfileService`; controller role checks, validation, and response shapes remain unchanged.
- Paginated school audit-event reads now live in `SchoolAuditService`; controller role checks, page parsing, and response shape remain unchanged.
- School fee account search/setup, payment recording, and payment reversal now live in `SchoolFeesService`; controller role checks, body validation, tenant scope, and response shapes remain unchanged.
- Class council preview, session-list reads, and the full commit transaction now live in `ClassCouncilService`; role checks, input parsing, duplicate-decision checks, and response shapes remain in the controller.
- Academic section list and structure reads now live in `AcademicSectionsService`; controller authorization and response shapes remain unchanged, and academic write transactions are untouched.
- Academic section creation and its backfill flag/audit transaction now live in `AcademicSectionsService`; authorization, input validation, and duplicate-name error behavior remain unchanged.
- Academic class and year creation transactions now live in `AcademicSectionsService`; controller authorization, input validation, section/year constraints, audit behavior, and duplicate-name errors remain unchanged.
- Academic subject and period creation transactions now live in `AcademicSectionsService`; controller authorization and validation, section/year checks, audit behavior, and duplicate-code errors remain unchanged.
- Subject offering and assessment creation transactions now live in `AcademicSectionsService`; controller authorization and validation, section consistency checks, audit behavior, and existing error codes remain unchanged.
- Subject-offering teacher assignment and class-teacher designation now live in `AcademicSectionsService`; controller authorization and validation, active-teacher checks, audit writes, and response shapes remain unchanged.
- Grading-policy version creation and bilingual academic comment upserts now live in `AcademicSectionsService`; controller role checks and validation, version ordering, audit writes, and response shapes remain unchanged.
- Legacy section mapping resolution and configuration-review transactions now live in `AcademicSectionsService`; controller authorization and validation, mapping consistency rules, backfill state updates, and audit behavior remain unchanged.
- The mobile role navigation slice is marked complete against the agreed role-frequency ordering: high-frequency destinations occupy the tabs and less frequent destinations remain in More. Usage telemetry can refine the order later without blocking the implemented slice.
- The school workspace table audit found that routed live data tables use `.module-table-wrap` and receive responsive card labels. Remaining direct table markup is in the older `WorkspaceSection`, which has no call site in the current dashboard route; slice 7 remains partial for dialog-flow review.
- The shared React Query providers are now present in mobile, school, and platform admin. Admin and school package dependencies are recorded in their manifests and the workspace lockfile; remaining request flows are tracked as partial work in slice 2.
- `pnpm --filter @academy/mobile typecheck` passed after the latest mobile changes; run the broader relevant app checks before closing this implementation pass.
