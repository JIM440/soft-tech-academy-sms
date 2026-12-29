# Platform customer operations

## Institution agreements

Commercial support or a super administrator can create a versioned institution agreement. The system stores the structured terms and a generated PDF in the institution’s private object storage. Only a super administrator can issue the draft. The school administrator or principal can download, accept, or reject an issued agreement from the school Documents workspace. Agreement creation, issue, response, and download grant are audited. The PDF is an operational offer record; acceptance is recorded in the application and does not initiate a payment.

## Migration and training tracking

Platform administrators can record migration and training status, target dates, completion dates, and internal notes for each institution. Completion time is recorded when the status becomes completed and cleared if the work is reopened. Keep notes operational and free of student data, passwords, access tokens, and provider secrets.

## Custom service lifecycle

Custom services move through `REQUESTED → SCOPED → PROPOSED → APPROVED → IN_PROGRESS → COMPLETED`. A request can be declined before approval, and an active service can be cancelled before completion. Proposals require a price and target date. A different platform operator must approve the proposal. Every change uses version checks and creates an audit event.

## Subscription access enforcement

School API access requires an active institution tenant and a `TRIAL` or `ACTIVE` subscription whose coverage dates include the current time. Newly activated institutions and existing active institutions without subscription history receive one 30-day zero-cost activation trial. Trial coverage is not renewable by reactivation after a subscription record exists. Paid coverage becomes active after approved payment evidence covers the subscription amount; reversing approved evidence returns an underfunded subscription to past due. New overlapping trial or active coverage is rejected. Expired coverage blocks web and mobile school API access with an actionable coverage error; sign-in and sign-out remain available.

## Public content, metrics, and media

Feature pages, testimonials, and metrics are versioned content drafts. Only super administrators can publish. Feature claims must match the released capability registry. Testimonials require bilingual copy, explicit publication consent, attribution, and an image path listed in `PUBLIC_MEDIA_APPROVED_PATHS`. The public endpoint also filters testimonials against the current allowlist, so removing a path suppresses it without changing its stored draft. Public metrics require bilingual labels, a non-sensitive value, source, past verification timestamp, approval reference, and explicit public disclosure. Only published records that still pass these checks are served publicly.

Keep the approved public image list as comma-separated public local paths, for example `/reference/approved-school-photo.jpg`. Store the corresponding consent or authorization evidence in the restricted operations record referenced by the content entry; do not put personal data in the environment variable.
