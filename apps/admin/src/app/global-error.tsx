"use client";

export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <html lang="en"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px", background: "#f3f6f3", color: "#183b2b", fontFamily: "Arial, sans-serif" }}>
    <main style={{ width: "min(100%, 460px)", padding: "36px 28px", border: "1px solid #dfe7e0", borderRadius: "14px", background: "white", textAlign: "center", boxShadow: "0 10px 30px rgba(22,48,33,.06)" }}>
      <img src="/logo-b.svg" alt="SoftTech Academy" style={{ width: 58, height: 58, objectFit: "contain" }} />
      <p style={{ margin: "22px 0 8px", color: "#426c53", fontSize: 12, fontWeight: 700, letterSpacing: ".12em" }}>PLATFORM ADMINISTRATION</p>
      <h1 style={{ margin: 0, fontSize: 28 }}>We couldn’t open this page.</h1>
      <p style={{ color: "#637268", lineHeight: 1.6 }}>Try again, or return to platform sign in.</p>
      <button onClick={retry} style={{ minHeight: 48, marginTop: 10, padding: "0 22px", border: 0, borderRadius: 9, background: "#08734d", color: "white", font: "inherit", fontWeight: 700, cursor: "pointer" }}>Try again</button>
    </main>
  </body></html>;
}
