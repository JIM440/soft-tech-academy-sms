import * as SQLite from "expo-sqlite";
import { SYNC_PROTOCOL_VERSION, type MarkDraft } from "@academy/offline-sync";
import type { MarkValue } from "@academy/contracts";
import { randomUUID } from "expo-crypto";

export let database: SQLite.SQLiteDatabase | null = null;

export async function initializeDatabase() {
  database ??= await SQLite.openDatabaseAsync("academy-local.db");
  await database.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS sync_draft (
      id TEXT PRIMARY KEY NOT NULL,
      tenant_id TEXT NOT NULL,
      protocol_version INTEGER NOT NULL,
      payload TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('queued','conflict','rejected')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sync_draft_tenant_state ON sync_draft(tenant_id, state, created_at);
  `);
}

export async function enqueueMarkDraft(tenantId: string, actorId: string, value: MarkValue): Promise<MarkDraft> {
  await initializeDatabase();
  const now = new Date().toISOString();
  const draft: MarkDraft = { id: randomUUID(), tenantId, actorId, value, state: "queued", createdAt: now };
  await database!.runAsync("INSERT INTO sync_draft (id, tenant_id, protocol_version, payload, state, created_at, updated_at) VALUES (?, ?, ?, ?, 'queued', ?, ?)", draft.id, tenantId, SYNC_PROTOCOL_VERSION, JSON.stringify(draft), now, now);
  return draft;
}

export async function pendingMarkDrafts(tenantId: string, actorId: string): Promise<MarkDraft[]> {
  await initializeDatabase();
  const rows = await database!.getAllAsync<{ payload: string; state: MarkDraft["state"] }>("SELECT payload, state FROM sync_draft WHERE tenant_id = ? ORDER BY created_at ASC", tenantId);
  return rows.map((row) => ({ ...JSON.parse(row.payload) as MarkDraft, state: row.state })).filter((draft) => draft.actorId === actorId);
}

export async function setMarkDraftState(id: string, state: MarkDraft["state"]) {
  await initializeDatabase();
  await database!.runAsync("UPDATE sync_draft SET state = ?, updated_at = ? WHERE id = ?", state, new Date().toISOString(), id);
}

export async function removeMarkDraft(id: string) {
  await initializeDatabase();
  await database!.runAsync("DELETE FROM sync_draft WHERE id = ?", id);
}
