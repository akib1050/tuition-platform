import type { Db } from "@/lib/db";

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Atomic fixed-window counter in Postgres: one upsert per check, safe across instances.
 * `key` should name the action and the subject, e.g. "signin:email:a@b.com".
 */
export async function rateLimit(
  db: Db, key: string, { limit, windowMs }: { limit: number; windowMs: number }, now = new Date(),
): Promise<RateLimitResult> {
  const cutoff = new Date(now.getTime() - windowMs);
  const rows = await db.$queryRaw<{ count: number; windowStart: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "windowStart") VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."windowStart" <= ${cutoff} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."windowStart" <= ${cutoff} THEN ${now} ELSE "RateLimit"."windowStart" END
    RETURNING "count", "windowStart"`;
  const { count, windowStart } = rows[0];
  // Occasionally sweep stale rows so the table stays small.
  if (Math.random() < 0.01) {
    await db.$executeRaw`DELETE FROM "RateLimit" WHERE "windowStart" < ${new Date(now.getTime() - 24 * 3600_000)}`;
  }
  const ok = count <= limit;
  return {
    ok,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: ok ? 0 : Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now.getTime()) / 1000)),
  };
}

export const LIMITS = {
  signinPerEmail: { limit: 5, windowMs: 15 * 60_000 },
  signinPerIp: { limit: 30, windowMs: 15 * 60_000 },
  inviteCreatePerTenant: { limit: 200, windowMs: 60 * 60_000 },
  inviteAcceptPerUser: { limit: 10, windowMs: 15 * 60_000 },
  joinRequestPerUser: { limit: 10, windowMs: 60 * 60_000 },
  joinRequestPerTenant: { limit: 100, windowMs: 60 * 60_000 },
  tenantCreatePerUser: { limit: 5, windowMs: 60 * 60_000 },
  slugCheckPerUser: { limit: 120, windowMs: 60_000 },
  examSavePerUser: { limit: 120, windowMs: 60_000 },
  examSubmitPerUser: { limit: 20, windowMs: 60_000 },
  exportPerTenant: { limit: 5, windowMs: 60 * 60_000 },
} as const;

export function retryMessage(r: RateLimitResult) {
  const mins = Math.ceil(r.retryAfterSeconds / 60);
  return `Too many attempts. Please try again in ${mins <= 1 ? "a minute" : `${mins} minutes`}.`;
}
