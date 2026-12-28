import { create } from "zustand";

export type SignedInMember = { fullName: string; email: string; role: string };
type SessionState = { tenantSlug: string | null; member: SignedInMember | null; setSession: (tenantSlug: string, member: SignedInMember) => void; clear: () => void };
export const useSession = create<SessionState>((set) => ({ tenantSlug: null, member: null, setSession: (tenantSlug, member) => set({ tenantSlug, member }), clear: () => set({ tenantSlug: null, member: null }) }));
