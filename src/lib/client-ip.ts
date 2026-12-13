import "server-only";
import { headers } from "next/headers";

/** Best-effort client IP behind a proxy/CDN (first X-Forwarded-For hop). */
export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
