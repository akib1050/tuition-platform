import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { exportTenantData } from "@/server/services/data-export";
import { createStudent } from "@/server/services/students";
import { createClass, enrollStudents } from "@/server/services/classes";
import { createStudentInvitation } from "@/server/services/invitations";
import { createTenantWithOwner } from "@/server/services/tenants";
import { makeUser, resetDb, testDb, validTenantInput } from "../helpers/db";
import { ctxFor, twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

describe("tenant data export", () => {
  it("contains this portal's data only, and no secrets", async () => {
    const { a, b } = await twoPortals();
    const s = await createStudent(testDb, a, { fullName: "Mine", email: "mine@example.com" });
    const k = await createClass(testDb, a, { name: "Batch" });
    await enrollStudents(testDb, a, k.id, [s.id]);
    await createStudentInvitation(testDb, a, s.id, {});
    await createStudent(testDb, b, { fullName: "Theirs" });

    const data = await exportTenantData(testDb, a);
    expect(data.students.map((x) => x.fullName)).toEqual(["Mine"]);
    expect(data.classes).toHaveLength(1);
    const json = JSON.stringify(data);
    expect(json).not.toContain("Theirs");
    expect(json).not.toContain("tokenHash");
    expect(json).not.toContain("sessionToken");
    expect(await testDb.auditLog.count({ where: { action: "tenant.exported" } })).toBe(1);
  });

  it("is owner-only", async () => {
    const { a } = await twoPortals();
    const teacher = await makeUser();
    await testDb.membership.create({ data: { tenantId: a.tenant.id, userId: teacher.id, role: "TEACHER" } });
    await expect(exportTenantData(testDb, await ctxFor(teacher.id, "tenant-a"))).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("deleting a tenant removes all its rows (cascade) and leaves others intact", async () => {
    const owner = await makeUser();
    const t = await createTenantWithOwner(testDb, owner.id, validTenantInput("to-delete"));
    const { a } = await twoPortals();
    const ctx = await ctxFor(owner.id, "to-delete");
    await createStudent(testDb, ctx, { fullName: "Gone" });
    await createStudent(testDb, a, { fullName: "Stays" });
    await testDb.tenant.delete({ where: { id: t.id } });
    expect(await testDb.studentProfile.count({ where: { tenantId: t.id } })).toBe(0);
    expect(await testDb.membership.count({ where: { tenantId: t.id } })).toBe(0);
    expect(await testDb.studentProfile.count()).toBe(1);
  });
});
