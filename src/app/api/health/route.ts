import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Liveness + database check for load balancers and uptime monitors. Reveals nothing sensitive. */
export async function GET() {
  const started = Date.now();
  let database: "ok" | "error" = "ok";
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
    ]);
  } catch {
    database = "error";
  }
  const ok = database === "ok";
  return NextResponse.json(
    { status: ok ? "ok" : "degraded", database, latencyMs: Date.now() - started, uptimeSeconds: Math.round(process.uptime()), version: process.env.APP_VERSION ?? "dev" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
