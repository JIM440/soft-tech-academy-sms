import * as SQLite from "expo-sqlite";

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
