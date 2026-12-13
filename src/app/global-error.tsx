"use client";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest?: string }).digest) : undefined;
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, background: "#f8fafc", color: "#0f172a" }}>
        <div style={{ textAlign: "center", maxWidth: 420, padding: 24 }}>
          <h1 style={{ fontSize: 22 }}>TuitionHub is having a problem</h1>
          <p style={{ color: "#475569", fontSize: 14 }}>Please try again in a moment.</p>
          {digest && <p style={{ fontFamily: "monospace", fontSize: 12, color: "#64748b" }}>Reference: {digest}</p>}
          <button type="button" onClick={() => retry()} style={{ marginTop: 16, padding: "10px 16px", borderRadius: 8, border: 0, background: "#2554e6", color: "#fff", cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
