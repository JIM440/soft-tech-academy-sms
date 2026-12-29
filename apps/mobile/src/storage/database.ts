import * as SQLite from "expo-sqlite";
import { SYNC_PROTOCOL_VERSION, type MarkDraft } from "@academy/offline-sync";
import type { MarkValue } from "@academy/contracts";
import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

const databaseKeyName = "academy-offline-db-key-v1";

async function getDatabaseKey() {
  if (!(await SecureStore.isAvailableAsync())) throw new Error("Secure storage is required to open the encrypted offline database.");
  let key = await SecureStore.getItemAsync(databaseKeyName);
  if (!key) {
    key = `${randomUUID()}${randomUUID()}${randomUUID()}${randomUUID()}`;
    await SecureStore.setItemAsync(databaseKeyName, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  return key;
}

async function migratePlaintextDraftDatabase(encrypted: SQLite.SQLiteDatabase) {
  const legacy = await SQLite.openDatabaseAsync("academy-local.db");
  let hasLegacyDraftTable = false;
  try {
    const table = await legacy.getFirstAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sync_draft'");
    if (!table) return;
    hasLegacyDraftTable = true;
    const rows = await legacy.getAllAsync<{ id: string; tenant_id: string; protocol_version: number; payload: string; state: string; created_at: string; updated_at: string }>("SELECT id, tenant_id, protocol_version, payload, state, created_at, updated_at FROM sync_draft ORDER BY created_at ASC");
    await encrypted.execAsync("BEGIN IMMEDIATE");
    try {
      for (const row of rows) {
        let draft: MarkDraft;
        try { draft = JSON.parse(row.payload) as MarkDraft; } catch { continue; }
        if (!draft?.id || draft.id !== row.id || !draft.actorId || !draft.tenantId || draft.tenantId !== row.tenant_id || !draft.value) continue;
        const state = row.state === "conflict" || row.state === "rejected" ? row.state : "queued";
        await encrypted.runAsync("INSERT OR IGNORE INTO sync_draft (id, tenant_id, actor_id, protocol_version, payload, state, created_at, updated_at, attempt_count, last_error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", row.id, row.tenant_id, draft.actorId, row.protocol_version, row.payload, state, row.created_at, row.updated_at, draft.attempts ?? 0, draft.lastError ?? null);
      }
      await encrypted.execAsync("COMMIT");
    } catch (error) {
      await encrypted.execAsync("ROLLBACK").catch(() => undefined);
      throw error;
    }
  } finally {
    await legacy.closeAsync();
    if (!hasLegacyDraftTable) await SQLite.deleteDatabaseAsync("academy-local.db");
  }
  await SQLite.deleteDatabaseAsync("academy-local.db");
}

export let database: SQLite.SQLiteDatabase | null = null;
let databaseInitialization: Promise<void> | null = null;

export async function initializeDatabase() {
  if (database) return;
  if (!databaseInitialization) databaseInitialization = openDatabase().finally(() => { databaseInitialization = null; });
  await databaseInitialization;
}

async function openDatabase() {
  if (database) return;
  const key = await getDatabaseKey();
  const opened = await SQLite.openDatabaseAsync("academy-local-encrypted-v1.db");
  const cipher = await opened.getFirstAsync<{ cipher_version: string }>("PRAGMA cipher_version");
  if (!cipher?.cipher_version) {
    await opened.closeAsync();
    throw new Error("Encrypted offline storage is unavailable in this app build. Install a native build with SQLCipher enabled.");
  }
  const escapedKey = key.replaceAll("'", "''");
  await opened.execAsync(`PRAGMA key = '${escapedKey}'`);
  await opened.getFirstAsync("SELECT count(*) AS count FROM sqlite_master");
  await opened.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS sync_draft (
      id TEXT PRIMARY KEY NOT NULL,
      tenant_id TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      protocol_version INTEGER NOT NULL,
      payload TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('queued','conflict','rejected')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT
    );
    CREATE INDEX IF NOT EXISTS sync_draft_tenant_state ON sync_draft(tenant_id, state, created_at);
  `);
  const columns = await opened.getAllAsync<{ name: string }>("PRAGMA table_info(sync_draft)");
  const columnNames = new Set(columns.map((column) => column.name));
  if (!columnNames.has("actor_id")) await opened.execAsync("ALTER TABLE sync_draft ADD COLUMN actor_id TEXT NOT NULL DEFAULT ''");
  if (!columnNames.has("attempt_count")) await opened.execAsync("ALTER TABLE sync_draft ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0");
  if (!columnNames.has("last_error")) await opened.execAsync("ALTER TABLE sync_draft ADD COLUMN last_error TEXT");
  const legacyActorless = await opened.getAllAsync<{ id: string; payload: string }>("SELECT id, payload FROM sync_draft WHERE actor_id = ''");
  for (const row of legacyActorless) {
    try { const draft = JSON.parse(row.payload) as MarkDraft; await opened.runAsync("UPDATE sync_draft SET actor_id = ? WHERE id = ?", draft.actorId, row.id); } catch { await opened.runAsync("DELETE FROM sync_draft WHERE id = ?", row.id); }
  }
  // A process can stop between the in-memory syncing state and the result write.
  // Persisted drafts remain queued so the server idempotency key safely replays them.
  await opened.runAsync("UPDATE sync_draft SET state = 'queued', updated_at = ? WHERE state = 'syncing'", new Date().toISOString());
  await migratePlaintextDraftDatabase(opened);
  database = opened;
}

export async function enqueueMarkDraft(tenantId: string, actorId: string, value: MarkValue): Promise<MarkDraft> {
  await initializeDatabase();
  const now = new Date().toISOString();
  const draft: MarkDraft = { id: randomUUID(), tenantId, actorId, value, state: "queued", attempts: 0, lastError: null, createdAt: now };
  await database!.runAsync("INSERT INTO sync_draft (id, tenant_id, actor_id, protocol_version, payload, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'queued', ?, ?)", draft.id, tenantId, actorId, SYNC_PROTOCOL_VERSION, JSON.stringify(draft), now, now);
  return draft;
}

export async function pendingMarkDrafts(tenantId: string, actorId: string): Promise<MarkDraft[]> {
  await initializeDatabase();
  const rows = await database!.getAllAsync<{ payload: string; state: MarkDraft["state"]; attempt_count: number; last_error: string | null }>("SELECT payload, state, attempt_count, last_error FROM sync_draft WHERE tenant_id = ? AND actor_id = ? ORDER BY created_at ASC", tenantId, actorId);
  return rows.map((row) => ({ ...JSON.parse(row.payload) as MarkDraft, state: row.state, attempts: row.attempt_count, lastError: row.last_error }));
}

export async function setMarkDraftState(id: string, state: Exclude<MarkDraft["state"], "syncing">, lastError: string | null = null) {
  await initializeDatabase();
  await database!.runAsync("UPDATE sync_draft SET state = ?, last_error = ?, updated_at = ? WHERE id = ?", state, lastError, new Date().toISOString(), id);
}

export async function recordMarkDraftAttempt(id: string, state: Exclude<MarkDraft["state"], "syncing">, lastError: string | null = null) {
  await initializeDatabase();
  await database!.runAsync("UPDATE sync_draft SET state = ?, attempt_count = attempt_count + 1, last_error = ?, updated_at = ? WHERE id = ?", state, lastError, new Date().toISOString(), id);
}

export async function removeMarkDraft(id: string) {
  await initializeDatabase();
  await database!.runAsync("DELETE FROM sync_draft WHERE id = ?", id);
}
