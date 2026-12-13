import { createTenantWithOwner } from "@/server/services/tenants";
import { resolveTenantAccess, type TenantContext } from "@/server/services/tenant-access";
import { makeUser, testDb, validTenantInput } from "./db";

export async function ctxFor(userId: string, slug: string): Promise<TenantContext> {
  const r = await resolveTenantAccess(testDb, userId, slug);
  if (!r.ok) throw new Error(`expected access to ${slug}, got ${r.reason}`);
  return r.ctx;
}

/** Two independent portals with their owners' contexts. */
export async function twoPortals() {
  const ownerA = await makeUser();
  const ownerB = await makeUser();
  await createTenantWithOwner(testDb, ownerA.id, validTenantInput("tenant-a"));
  await createTenantWithOwner(testDb, ownerB.id, validTenantInput("tenant-b"));
  return { ownerA, ownerB, a: await ctxFor(ownerA.id, "tenant-a"), b: await ctxFor(ownerB.id, "tenant-b") };
}
