import type { MarkValue } from "@academy/contracts";

export type DraftState = "queued" | "syncing" | "conflict" | "rejected";
export type MarkDraft = {
  id: string;
  tenantId: string;
  actorId: string;
  createdAt: string;
  state: DraftState;
  attempts: number;
  lastError?: string | null;
  value: MarkValue;
};

export const SYNC_PROTOCOL_VERSION = 1;

export function canRetryDraft(draft: MarkDraft, currentTenantId: string, revoked: boolean) {
  return draft.tenantId === currentTenantId && !revoked && draft.state === "queued";
}

export function reconcileVersion(local: number, server: number): "apply" | "conflict" {
  return local === server ? "apply" : "conflict";
}
