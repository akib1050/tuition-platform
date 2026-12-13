import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { LIMITS, rateLimit } from "@/server/rate-limit";
import { exportTenantData } from "@/server/services/data-export";
import { resolveTenantAccess } from "@/server/services/tenant-access";

export const dynamic = "force-dynamic";

/** GET /p/<slug>/export — owner-only JSON download of the whole portal. */
export async function GET(_req: Request, ctx: RouteContext<"/p/[slug]/export">) {
  const { slug } = await ctx.params;
  const session = await auth();
  if (!session?.user || session.user.isActive === false) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const access = await resolveTenantAccess(db, session.user.id, slug);
  if (!access.ok || access.ctx.membership.role !== "OWNER") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const limit = await rateLimit(db, `export:tenant:${access.ctx.tenant.id}`, LIMITS.exportPerTenant);
  if (!limit.ok) return NextResponse.json({ error: "Too many exports. Try again later." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });

  const data = await exportTenantData(db, access.ctx);
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-export-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
