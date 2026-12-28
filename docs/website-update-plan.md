# Public website and feature pages implementation plan

This checklist tracks `SoftTech_Academy_Landing_and_Feature_Pages_Update_Prompt.md`.

1. **Audit and content boundaries** — mapped routes, media, API and shipped capabilities; withheld unverified claims, testimonials, pricing, counts and store listings. (complete)
2. **Visual system and assets** — retained the existing brand, added original educator photography, responsive two-column layouts and clearly identified illustrative product previews. (complete)
3. **Landing page** — refreshed bilingual hero, navigation, feature summaries, sample report, parents section, workspace previews, school-type pathways, FAQ, contact form and footer. (complete)
4. **Feature and solution pages** — added a bilingual feature directory and supported-workflow details, primary/secondary school pathways, responsive illustrations, localized metadata and sitemap. (complete)
5. **Public content API** — added persisted website content, seeded bilingual feature content, and public endpoints that expose only published records. Applied the migration to the configured Neon database. (complete)
6. **Platform Admin CMS** — added bilingual feature and testimonial editors with search, status filters, JSON preview, draft/publish/hide, ordering, role-gated publication and audit logging. (complete)
7. **Verification** — API, marketing and admin typechecks/builds pass; confirmed the migrated public features endpoint responds with seeded records. (complete)

## Still requires approved source material or product work

- Replace illustrative UI cards with screenshots from an approved, representative school workspace before calling them actual product screens.
- Add real testimonial content only after confirming the quote, identity, institution, image rights and publication consent.
- Configure verified WhatsApp, phone and email addresses in the marketing deployment environment; the page shows clear placeholders until then.
- Product functions not connected in the current school API (including a complete fee ledger, offline sync, lifecycle administration, report generation and complete export handover) remain labelled as unavailable or requiring confirmation.
