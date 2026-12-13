import { randomBytes } from "node:crypto";
import { type BrowserContext } from "@playwright/test";
import { Pool } from "pg";

// Plain SQL (not the Prisma client) so Playwright's loader doesn't need to handle the generated ESM client.
export const pool = new Pool({ connectionString: process.env.E2E_DATABASE_URL });
export const sql = async <T = Record<string, unknown>>(text: string, params: unknown[] = []) => (await pool.query(text, params)).rows as T[];
const cuid = () => `e2e${randomBytes(10).toString("hex")}`;

export async function resetE2eDb() {
  const tables = await sql<{ tablename: string }>(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`);
  await sql(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
}

/**
 * Sign a browser context in as `email` by creating a real database session — the same
 * thing Auth.js does after Google or a magic link — so tests don't depend on email delivery.
 */
export async function signInAs(context: BrowserContext, email: string, opts: { name?: string; isPlatformAdmin?: boolean } = {}) {
  const [user] = await sql<{ id: string }>(
    `INSERT INTO "User" (id, email, name, "emailVerified", "isPlatformAdmin", "updatedAt") VALUES ($1, $2, $3, now(), $4, now())
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`,
    [cuid(), email, opts.name ?? email.split("@")[0], opts.isPlatformAdmin ?? false],
  );
  const sessionToken = randomBytes(32).toString("hex");
  await sql(`INSERT INTO "Session" ("sessionToken", "userId", expires, "updatedAt") VALUES ($1, $2, now() + interval '1 day', now())`, [sessionToken, user.id]);
  const url = new URL(`http://localhost:${process.env.E2E_PORT ?? 3200}`);
  await context.addCookies([{ name: "authjs.session-token", value: sessionToken, domain: url.hostname, path: "/", httpOnly: true, sameSite: "Lax" }]);
  return user;
}

export const uid = () => randomBytes(3).toString("hex");

/** Wall-clock "YYYY-MM-DDTHH:mm" in Asia/Dhaka, offset by minutes (portals default to Dhaka). */
export function dhakaLocal(offsetMinutes: number) {
  return new Date(Date.now() + offsetMinutes * 60_000 + 6 * 3600_000).toISOString().slice(0, 16);
}

export { cuid };
