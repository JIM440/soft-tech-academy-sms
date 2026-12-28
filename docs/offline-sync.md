# Offline sync contract

Protocol version `1` is defined in `packages/offline-sync`. Each draft carries a tenant ID, actor ID, created timestamp, and the server version it was based on. Native structured drafts use Expo SQLite; web drafts will use IndexedDB. Neither store contains auth tokens or refresh credentials.

Before a queued mark can be sent, the client must verify the active school/session, actor status, assignment, and that the result run is still editable on the server. A stale version becomes a conflict; it is never silently overwritten. A revoked account, changed tenant, or submitted/approved result rejects the queued edit and requires a visible recovery message. Local cached data is minimum-necessary and should be cleared at logout or after the configured retention window.

The current apps create the native draft table but do not yet queue mark edits or perform sync. Web IndexedDB storage, retry scheduling, merge UI, background retry, and migration/restart/conflict tests remain outstanding.
