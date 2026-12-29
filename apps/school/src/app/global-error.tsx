"use client";

export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <html lang="en"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px", background: "#f3f7f3", color: "#173b2b", fontFamily: "Arial, sans-serif" }}>
    <main style={{ width: "min(100%, 480px)", padding: "36px 28px", border: "1px solid #dce7de", borderRadius: "18px", background: "#fff", textAlign: "center", boxShadow: "0 14px 44px rgba(20,55,34,.07)" }}>
      <img src="/logo-b.svg" alt="SoftTech Academy" style={{ width: 58, height: 58, objectFit: "contain" }} />
      <p style={{ margin: "22px 0 8px", color: "#557361", fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>SOFTTECH ACADEMY</p>
      <h1 style={{ margin: 0, fontSize: 28 }}>We couldn’t open this page.</h1>
      <p style={{ color: "#607267", lineHeight: 1.6 }}>Try again, or return to the home page.</p>
      <button onClick={retry} style={{ minHeight: 48, marginTop: 10, padding: "0 22px", border: 0, borderRadius: 9, background: "#08734d", color: "white", font: "inherit", fontWeight: 700, cursor: "pointer" }}>Try again</button>
    </main>
  </body></html>;
}
