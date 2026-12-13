import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTenantWithOwner, isSlugAvailable } from "@/server/services/tenants";
import { AppError } from "@/server/errors";
import { makeUser, resetDb, testDb, validTenantInput } from "../helpers/db";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

async function counts() {
  const [tenants, memberships, profiles, audits] = await Promise.all([
    testDb.tenant.count(), testDb.membership.count(), testDb.teacherProfile.count(), testDb.auditLog.count(),
  ]);
  return { tenants, memberships, profiles, audits };
}

describe("tenant onboarding", () => {
  it("creates tenant, owner membership, teacher profile and audit entry together", async () => {
    const owner = await makeUser();
    const tenant = await createTenantWithOwner(testDb, owner.id, validTenantInput("alpha-coaching"));

    expect(tenant.slug).toBe("alpha-coaching");
    expect(tenant.termsAcceptedAt).toBeInstanceOf(Date);
    const membership = await testDb.membership.findUniqueOrThrow({
      where: { tenantId_userId: { tenantId: tenant.id, userId: owner.id } },
    });
    expect(membership).toMatchObject({ role: "OWNER", status: "ACTIVE" });
    expect(await counts()).toEqual({ tenants: 1, memberships: 1, profiles: 1, audits: 1 });
  });

  it("rejects a duplicate slug with a helpful message and creates nothing extra", async () => {
    const a = await makeUser();
    const b = await makeUser();
    await createTenantWithOwner(testDb, a.id, validTenantInput("taken-slug"));

    const err = await createTenantWithOwner(testDb, b.id, validTenantInput("taken-slug")).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe("CONFLICT");
    expect(err.fieldErrors.slug[0]).toMatch(/already taken/);
    expect(await counts()).toEqual({ tenants: 1, memberships: 1, profiles: 1, audits: 1 });
  });

  it("rejects invalid input before touching the database", async () => {
    const owner = await makeUser();
    const err = await createTenantWithOwner(testDb, owner.id, { ...validTenantInput("admin"), acceptTerms: false as true }).catch((e) => e);
    expect(err.code).toBe("VALIDATION");
    expect(Object.keys(err.fieldErrors)).toEqual(expect.arrayContaining(["slug", "acceptTerms"]));
    expect((await counts()).tenants).toBe(0);
  });

  it("rolls back the tenant if a later step fails (no partial portal)", async () => {
    const err = await createTenantWithOwner(testDb, "missing-user-id", validTenantInput("orphan-portal")).catch((e) => e);
    expect(err).toBeTruthy();
    expect(await counts()).toEqual({ tenants: 0, memberships: 0, profiles: 0, audits: 0 });
  });

  it("reports slug availability", async () => {
    const owner = await makeUser();
    await createTenantWithOwner(testDb, owner.id, validTenantInput("busy"));
    expect((await isSlugAvailable(testDb, "busy")).available).toBe(false);
    expect((await isSlugAvailable(testDb, "Free-One")).available).toBe(true);
    expect((await isSlugAvailable(testDb, "api")).available).toBe(false);
  });
});
