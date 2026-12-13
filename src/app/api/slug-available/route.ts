import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { isSlugAvailable } from "@/server/services/tenants";
import { LIMITS, rateLimit } from "@/server/rate-limit";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limit = await rateLimit(db, `slug-check:user:${session.user.id}`, LIMITS.slugCheckPerUser);
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const slug = request.nextUrl.searchParams.get("slug") ?? "";
  return NextResponse.json(await isSlugAvailable(db, slug), {
    headers: { "Cache-Control": "no-store" },
  });
}
