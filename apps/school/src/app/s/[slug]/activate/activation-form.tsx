"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { playSuccessSound } from "../../../../lib/success-sound";

export function ActivationForm({ tenantSlug, token }: { tenantSlug: string; token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError("");
    if (!token) { setError("This activation link is missing its invitation token."); return; }
    if (password !== confirmation) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/invite/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantSlug, token, password }), cache: "no-store" });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "This invitation could not be accepted.");
      playSuccessSound();
      router.replace(`/s/${encodeURIComponent(tenantSlug)}/sign-in?activated=1`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "This invitation could not be accepted."); }
    finally { setBusy(false); }
  }
  return <form className="signin-form" onSubmit={submit}><h2>Activate your account</h2><p className="signin-subtitle">Choose a unique password with at least 16 characters. This one-time invitation expires after seven days.</p>{error && <div className="signin-error" role="alert">{error}</div>}<label>Password<input type="password" autoComplete="new-password" minLength={16} maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} required /></label><label>Confirm password<input type="password" autoComplete="new-password" minLength={16} maxLength={200} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label><button className="primary-button" type="submit" disabled={busy}>{busy ? "Activating account…" : "Set password and activate"}</button></form>;
}
