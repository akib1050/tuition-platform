import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { findUserForAdmin, setUserActive, signOutEverywhere } from "@/server/services/accounts";
import { resolveTenantAccess } from "@/server/services/tenant-access";
import { makeUser, resetDb, testDb } from "../helpers/db";
import { twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

const session = (userId: string, n: number) =>
  testDb.session.create({ data: { userId, sessionToken: `tok-${userId}-${n}`, expires: new Date(Date.now() + 86_400_000) } });

describe("account controls", () => {
  it("signs a user out of every device", async () => {
    const u = await makeUser();
    await session(u.id, 1); await session(u.id, 2);
    expect(await signOutEverywhere(testDb, u.id)).toBe(2);
    expect(await testDb.session.count({ where: { userId: u.id } })).toBe(0);
  });

  it("lets a platform admin deactivate (and sign out) or reactivate a user", async () => {
    const { ownerA } = await twoPortals();
    const admin = await makeUser({ isPlatformAdmin: true });
    await session(ownerA.id, 1);
    const found = await findUserForAdmin(testDb, { userId: admin.id, isPlatformAdmin: true }, ownerA.email!.toUpperCase());
    expect(found?.memberships[0].tenant.slug).toBe("tenant-a");

    await setUserActive(testDb, { userId: admin.id, isPlatformAdmin: true }, ownerA.id, false);
    expect(await testDb.session.count({ where: { userId: ownerA.id } })).toBe(0);
    expect((await resolveTenantAccess(testDb, ownerA.id, "tenant-a")).ok).toBe(false);
    await setUserActive(testDb, { userId: admin.id, isPlatformAdmin: true }, ownerA.id, true);
    expect((await resolveTenantAccess(testDb, ownerA.id, "tenant-a")).ok).toBe(true);
    expect(await testDb.auditLog.count({ where: { action: { startsWith: "account." } } })).toBe(2);
  });

  it("refuses non-admins and self-deactivation", async () => {
    const u = await makeUser();
    const admin = await makeUser({ isPlatformAdmin: true });
    await expect(setUserActive(testDb, { userId: u.id, isPlatformAdmin: false }, admin.id, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(findUserForAdmin(testDb, { userId: u.id, isPlatformAdmin: false }, "x@y.z")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(setUserActive(testDb, { userId: admin.id, isPlatformAdmin: true }, admin.id, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
