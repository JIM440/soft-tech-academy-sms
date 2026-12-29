export type WebDraftState = "queued" | "syncing" | "conflict" | "rejected";
export type WebMarkDraft = {
  id: string;
  tenantSlug: string;
  actorEmail: string;
  assessmentId: string;
  enrollmentId: string;
  payload: { assessmentId: string; enrollmentId: string; score: number | null; competencyCode: string | null; status: "SCORED" | "ABSENT" | "EXEMPT" | "MISSING"; expectedVersion: number };
  state: WebDraftState;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
};

const databaseName = "academy-web-offline-v1";
const storeName = "mark-drafts";
const cacheStoreName = "offline-reads";
function openDatabase() {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Offline draft storage is not available in this browser."));
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 2);
    request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains(storeName)) { const store = db.createObjectStore(storeName, { keyPath: "id" }); store.createIndex("scope", ["tenantSlug", "actorEmail", "createdAt"]); store.createIndex("entity", ["tenantSlug", "actorEmail", "assessmentId", "enrollmentId"]); } if (!db.objectStoreNames.contains(cacheStoreName)) db.createObjectStore(cacheStoreName, { keyPath: "key" }); };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error ?? new Error("Could not open offline draft storage.")); request.onblocked = () => reject(new Error("Offline draft storage is busy in another tab. Close the other tab and retry."));
  });
}
function requestResult<T>(request: IDBRequest<T>) { return new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error ?? new Error("Offline storage request failed.")); }); }
function transactionDone(transaction: IDBTransaction) { return new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error ?? new Error("Offline storage transaction failed.")); transaction.onabort = () => reject(transaction.error ?? new Error("Offline storage transaction was cancelled.")); }); }
function scopeKey(draft: Pick<WebMarkDraft, "tenantSlug" | "actorEmail" | "assessmentId" | "enrollmentId">) { return [draft.tenantSlug, draft.actorEmail, draft.assessmentId, draft.enrollmentId]; }

export async function listWebDrafts(tenantSlug: string, actorEmail: string) {
  const db = await openDatabase(); try { const tx = db.transaction(storeName, "readonly"); const rows = await requestResult(tx.objectStore(storeName).index("scope").getAll(IDBKeyRange.bound([tenantSlug, actorEmail, ""], [tenantSlug, actorEmail, "\uffff"]))); await transactionDone(tx); return rows as WebMarkDraft[]; } finally { db.close(); }
}
export async function recoverInterruptedWebDrafts(tenantSlug: string, actorEmail: string) { const rows = await listWebDrafts(tenantSlug, actorEmail); const interrupted = rows.filter((draft) => draft.state === "syncing"); await Promise.all(interrupted.map((draft) => updateWebDraft({ ...draft, state: "queued", attempts: draft.attempts + 1, lastError: "Recovered after the browser stopped during sync. Retrying with the same idempotency key." }))); return listWebDrafts(tenantSlug, actorEmail); }

export async function queueWebDraft(input: Omit<WebMarkDraft, "id" | "state" | "attempts" | "lastError" | "createdAt" | "updatedAt"> & { operationId?: string }) {
  const { operationId, ...draftInput } = input; const db = await openDatabase(); try { const tx = db.transaction(storeName, "readwrite"); const store = tx.objectStore(storeName); const existing = await requestResult<WebMarkDraft[]>(store.index("entity").getAll(scopeKey(draftInput))); const now = new Date().toISOString(); const queued = existing.find((item) => item.state === "queued" && item.attempts === 0); const draft: WebMarkDraft = queued ? { ...queued, payload: draftInput.payload, updatedAt: now, lastError: null } : { ...draftInput, id: operationId ?? crypto.randomUUID(), state: "queued", attempts: 0, lastError: null, createdAt: now, updatedAt: now }; store.put(draft); await transactionDone(tx); return draft; } finally { db.close(); }
}

export async function updateWebDraft(draft: WebMarkDraft) { const db = await openDatabase(); try { const tx = db.transaction(storeName, "readwrite"); tx.objectStore(storeName).put({ ...draft, updatedAt: new Date().toISOString() }); await transactionDone(tx); } finally { db.close(); } }
export async function deleteWebDraft(id: string, tenantSlug: string, actorEmail: string) { const db = await openDatabase(); try { const tx = db.transaction(storeName, "readwrite"); const store = tx.objectStore(storeName); const current = await requestResult<WebMarkDraft | undefined>(store.get(id)); if (current?.tenantSlug === tenantSlug && current.actorEmail === actorEmail) store.delete(id); await transactionDone(tx); } finally { db.close(); } }

function cacheKey(tenantSlug: string, actorEmail: string, name: string) { return `${tenantSlug}\u0000${actorEmail}\u0000${name}`; }
export async function cacheWebRead(tenantSlug: string, actorEmail: string, name: string, value: unknown) { const db = await openDatabase(); try { const tx = db.transaction(cacheStoreName, "readwrite"); tx.objectStore(cacheStoreName).put({ key: cacheKey(tenantSlug, actorEmail, name), value, updatedAt: new Date().toISOString() }); await transactionDone(tx); } finally { db.close(); } }
export async function readWebRead<T>(tenantSlug: string, actorEmail: string, name: string) { const db = await openDatabase(); try { const tx = db.transaction(cacheStoreName, "readonly"); const result = await requestResult<{ value: T } | undefined>(tx.objectStore(cacheStoreName).get(cacheKey(tenantSlug, actorEmail, name))); await transactionDone(tx); return result?.value ?? null; } finally { db.close(); } }
