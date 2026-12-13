import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createTenantWithOwner,
  getTenantOverview,
  getTenantSettings,
  listPortalsForUser,
  updateTenantSettings,
} from "@/server/services/tenants";
import { resolveTenantAccess, type TenantContext } from "@/server/services/tenant-access";
import { listTenantsForAdmin, setTenantStatus } from "@/server/services/platform-admin";
import { makeUser, resetDb, testDb, validTenantInput } from "../helpers/db";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

async function twoTenants() {
  const ownerA = await makeUser();
  const ownerB = await makeUser();
  const tenantA = await createTenantWithOwner(testDb, ownerA.id, validTenantInput("tenant-a"));
  const tenantB = await createTenantWithOwner(testDb, ownerB.id, validTenantInput("tenant-b"));
  return { ownerA, ownerB, tenantA, tenantB };
}

async function ctxFor(userId: string, slug: string): Promise<TenantContext> {
  const r = await resolveTenantAccess(testDb, userId, slug);
  if (!r.ok) throw new Error(`expected access, got ${r.reason}`);
  return r.ctx;
}

const settings = (name: string) => ({ name, country: "BD", timeZone: "Asia/Dhaka", language: "en" as const });

describe("tenant isolation", () => {
  it("lets a member into their own portal only", async () => {
    const { ownerA, tenantA } = await twoTenants();
    const own = await resolveTenantAccess(testDb, ownerA.id, "tenant-a");
    expect(own.ok && own.ctx.tenant.id).toBe(tenantA.id);

    const other = await resolveTenantAccess(testDb, ownerA.id, "tenant-b");
    expect(other).toEqual({ ok: false, reason: "not_found" });
  });

  it("gives the same answer for another tenant's portal and a portal that doesn't exist", async () => {
    const { ownerA } = await twoTenants();
    expect(await resolveTenantAccess(testDb, ownerA.id, "tenant-b")).toEqual(
      await resolveTenantAccess(testDb, ownerA.id, "no-such-portal"),
    );
  });

  it("denies access for disabled memberships and deactivated users", async () => {
    const { ownerA, ownerB, tenantA } = await twoTenants();
    await testDb.membership.updateMany({ where: { tenantId: tenantA.id }, data: { status: "DISABLED" } });
    expect((await resolveTenantAccess(testDb, ownerA.id, "tenant-a")).ok).toBe(false);

    await testDb.user.update({ where: { id: ownerB.id }, data: { isActive: false } });
    expect((await resolveTenantAccess(testDb, ownerB.id, "tenant-b")).ok).toBe(false);
  });

  it("only changes the caller's own tenant settings", async () => {
    const { ownerA, tenantB } = await twoTenants();
    const ctxA = await ctxFor(ownerA.id, "tenant-a");

    await updateTenantSettings(testDb, ctxA, settings("Renamed A"));

    expect((await getTenantSettings(testDb, ctxA)).name).toBe("Renamed A");
    const b = await testDb.tenant.findUniqueOrThrow({ where: { id: tenantB.id } });
    expect(b.name).toBe("Portal tenant-b");
  });

  it("ignores a forged tenant id smuggled into settings input", async () => {
    const { ownerA, tenantB } = await twoTenants();
    const ctxA = await ctxFor(ownerA.id, "tenant-a");
    await updateTenantSettings(testDb, ctxA, { ...settings("Hijack"), id: tenantB.id, slug: "tenant-b" } as never);
    const b = await testDb.tenant.findUniqueOrThrow({ where: { id: tenantB.id } });
    expect(b.name).toBe("Portal tenant-b");
    const a = await testDb.tenant.findUniqueOrThrow({ where: { slug: "tenant-a" } });
    expect(a.name).toBe("Hijack");
  });

  it("forbids non-owners from changing settings", async () => {
    const { tenantA } = await twoTenants();
    const teacher = await makeUser();
    await testDb.membership.create({ data: { tenantId: tenantA.id, userId: teacher.id, role: "TEACHER" } });
    const ctx = await ctxFor(teacher.id, "tenant-a");
    await expect(updateTenantSettings(testDb, ctx, settings("Nope"))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("scopes dashboard numbers and activity to the tenant", async () => {
    const { ownerA, tenantB } = await twoTenants();
    const student = await makeUser();
    await testDb.membership.create({ data: { tenantId: tenantB.id, userId: student.id, role: "STUDENT" } });

    const overview = await getTenantOverview(testDb, await ctxFor(ownerA.id, "tenant-a"));
    expect(overview.students).toBe(0);
    expect(overview.teachers).toBe(1);
    expect(overview.recentActivity).toHaveLength(1);
  });

  it("lists only the user's own portals", async () => {
    const { ownerA } = await twoTenants();
    const portals = await listPortalsForUser(testDb, ownerA.id);
    expect(portals.map((p) => p.slug)).toEqual(["tenant-a"]);
  });
});

describe("platform administration", () => {
  it("is forbidden to ordinary users", async () => {
    const { ownerA, tenantB } = await twoTenants();
    const actor = { userId: ownerA.id, isPlatformAdmin: false };
    await expect(listTenantsForAdmin(testDb, actor)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(setTenantStatus(testDb, actor, tenantB.id, "SUSPENDED")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("suspends a tenant, blocks its members and records an audit entry", async () => {
    const { ownerB, tenantB } = await twoTenants();
    const admin = await makeUser({ isPlatformAdmin: true });
    await setTenantStatus(testDb, { userId: admin.id, isPlatformAdmin: true }, tenantB.id, "SUSPENDED");

    expect(await resolveTenantAccess(testDb, ownerB.id, "tenant-b")).toEqual({ ok: false, reason: "suspended" });
    const log = await testDb.auditLog.findFirstOrThrow({ where: { action: "tenant.suspended" } });
    expect(log).toMatchObject({ tenantId: tenantB.id, actorUserId: admin.id });
  });

  it("does not hand platform admins tenant membership", async () => {
    await twoTenants();
    const admin = await makeUser({ isPlatformAdmin: true });
    expect((await resolveTenantAccess(testDb, admin.id, "tenant-a")).ok).toBe(false);
  });
});

import { getPlatformUsage, getTenantForAdmin, listSecurityEvents } from "@/server/services/platform-admin";

describe("platform analytics", () => {
  it("returns counts only, and only to platform admins", async () => {
    const { ownerA, tenantA } = await twoTenants();
    const admin = await makeUser({ isPlatformAdmin: true });
    const actor = { userId: admin.id, isPlatformAdmin: true };
    const usage = await getPlatformUsage(testDb, actor);
    expect(usage).toMatchObject({ tenants: 2, activeTenants30: 2, newTenants30: 2 });
    expect(usage.signupsByWeek.reduce((s, w) => s + w.count, 0)).toBe(2);
    const detail = await getTenantForAdmin(testDb, actor, tenantA.id);
    expect(detail.recent[0]).not.toHaveProperty("metadata");
    expect(detail.memberships[0].user.email).toBe(ownerA.email);
    await setTenantStatus(testDb, actor, tenantA.id, "SUSPENDED");
    expect((await listSecurityEvents(testDb, actor))[0].action).toBe("tenant.suspended");
    const nope = { userId: ownerA.id, isPlatformAdmin: false };
    await expect(getPlatformUsage(testDb, nope)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getTenantForAdmin(testDb, nope, tenantA.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
