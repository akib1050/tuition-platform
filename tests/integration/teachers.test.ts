import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  createTeacherInvitation, listAssignableTeachers, listStaff, revokeTeacherInvitation, setClassTeachers, setTeacherActive,
} from "@/server/services/teachers";
import { acceptInvitation, getInvitationPreview } from "@/server/services/invitations";
import { createClass, getClass } from "@/server/services/classes";
import { createStudent, listStudents } from "@/server/services/students";
import { getTenantSettings } from "@/server/services/tenants";
import { exportTenantData } from "@/server/services/data-export";
import { listSecurityEvents, setTenantPlan } from "@/server/services/platform-admin";
import { resolveTenantAccess } from "@/server/services/tenant-access";
import { makeUser, makeUserWithEmail, resetDb, testDb } from "../helpers/db";
import { ctxFor, twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

async function withTeacher(email = "teacher@example.com") {
  const portals = await twoPortals();
  const { token } = await createTeacherInvitation(testDb, portals.a, { email });
  const user = await makeUserWithEmail(email);
  await acceptInvitation(testDb, { token, userId: user.id, userEmail: user.email });
  return { ...portals, teacher: user, t: await ctxFor(user.id, "tenant-a") };
}

describe("teacher invitations", () => {
  it("the invited email becomes a teacher with a profile", async () => {
    const { t, teacher } = await withTeacher();
    expect(t.membership.role).toBe("TEACHER");
    const profile = await testDb.teacherProfile.findUniqueOrThrow({ where: { tenantId_userId: { tenantId: t.tenant.id, userId: teacher.id } } });
    expect(profile.displayName).toBe("teacher");
    expect(await testDb.auditLog.count({ where: { action: "teacher.joined" } })).toBe(1);
  });

  it("previews as a teacher invitation and rejects any other email", async () => {
    const { a } = await twoPortals();
    const { token } = await createTeacherInvitation(testDb, a, { email: "teacher@example.com" });
    expect(await getInvitationPreview(testDb, token)).toMatchObject({ state: "valid", role: "TEACHER", studentName: null });
    const other = await makeUserWithEmail("other@example.com");
    await expect(acceptInvitation(testDb, { token, userId: other.id, userEmail: other.email })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("teachers can do academic work but not owner-only work", async () => {
    const { t } = await withTeacher();
    await createStudent(testDb, t, { fullName: "Taught Student" });
    expect((await listStudents(testDb, t)).total).toBe(1);
    await expect(getTenantSettings(testDb, t)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(exportTenantData(testDb, t)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listStaff(testDb, t)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createTeacherInvitation(testDb, t, { email: "x@example.com" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("refuses the owner's email, students' emails and existing teachers", async () => {
    const { a, ownerA } = await withTeacher();
    await expect(createTeacherInvitation(testDb, a, { email: ownerA.email! })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(createTeacherInvitation(testDb, a, { email: "TEACHER@example.com" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(createTeacherInvitation(testDb, a, { email: "nope" })).rejects.toMatchObject({ code: "VALIDATION" });

    const student = await makeUserWithEmail("kid@example.com");
    await testDb.membership.create({ data: { tenantId: a.tenant.id, userId: student.id, role: "STUDENT" } });
    await expect(createTeacherInvitation(testDb, a, { email: "kid@example.com" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("re-inviting cancels the earlier link, and the owner can revoke", async () => {
    const { a } = await twoPortals();
    const first = await createTeacherInvitation(testDb, a, { email: "t@example.com" });
    const second = await createTeacherInvitation(testDb, a, { email: "t@example.com" });
    expect((await getInvitationPreview(testDb, first.token))?.state).toBe("revoked");
    expect((await listStaff(testDb, a)).invitations.map((i) => i.id)).toEqual([second.invitation.id]);
    await revokeTeacherInvitation(testDb, a, second.invitation.id);
    expect((await getInvitationPreview(testDb, second.token))?.state).toBe("revoked");
  });

  it("lists staff for the owner", async () => {
    const { a } = await withTeacher();
    const staff = await listStaff(testDb, a);
    expect(staff.members.map((m) => [m.role, m.status])).toEqual([["OWNER", "ACTIVE"], ["TEACHER", "ACTIVE"]]);
  });
});

describe("turning a teacher's access off", () => {
  it("removes access at once and restores it when turned back on", async () => {
    const { a, teacher } = await withTeacher();
    await setTeacherActive(testDb, a, teacher.id, false);
    expect((await resolveTenantAccess(testDb, teacher.id, "tenant-a")).ok).toBe(false);
    expect(await listAssignableTeachers(testDb, a)).toHaveLength(1);
    await setTeacherActive(testDb, a, teacher.id, true);
    expect((await resolveTenantAccess(testDb, teacher.id, "tenant-a")).ok).toBe(true);
  });

  it("can't be used on the owner or on yourself", async () => {
    const { a, ownerA } = await withTeacher();
    await expect(setTeacherActive(testDb, a, ownerA.id, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const stranger = await makeUser();
    await expect(setTeacherActive(testDb, a, stranger.id, false)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("a disabled teacher can be invited back", async () => {
    const { a, teacher } = await withTeacher();
    await setTeacherActive(testDb, a, teacher.id, false);
    const { token } = await createTeacherInvitation(testDb, a, { email: teacher.email! });
    await acceptInvitation(testDb, { token, userId: teacher.id, userEmail: teacher.email });
    expect((await resolveTenantAccess(testDb, teacher.id, "tenant-a")).ok).toBe(true);
  });
});

describe("assigning teachers to classes", () => {
  it("replaces the class's teachers", async () => {
    const { a } = await withTeacher();
    const klass = await createClass(testDb, a, { name: "HSC Physics" });
    const teachers = await listAssignableTeachers(testDb, a);
    await setClassTeachers(testDb, a, klass.id, teachers.map((x) => x.id));
    expect((await getClass(testDb, a, klass.id)).teachers).toHaveLength(2);
    await setClassTeachers(testDb, a, klass.id, []);
    expect((await getClass(testDb, a, klass.id)).teachers).toHaveLength(0);
  });
});

describe("tenant isolation", () => {
  it("another portal can't invite into, list, revoke, or disable mine", async () => {
    const { b, a, teacher } = await withTeacher();
    const { invitation } = await createTeacherInvitation(testDb, a, { email: "pending@example.com" });
    expect((await listStaff(testDb, b)).members.map((m) => m.role)).toEqual(["OWNER"]);
    expect((await listStaff(testDb, b)).invitations).toEqual([]);
    await expect(revokeTeacherInvitation(testDb, b, invitation.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setTeacherActive(testDb, b, teacher.id, false)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await resolveTenantAccess(testDb, teacher.id, "tenant-b")).ok).toBe(false);
  });

  it("can't assign another portal's teacher, or touch another portal's class", async () => {
    const { a, b } = await withTeacher();
    const mine = await createClass(testDb, a, { name: "Mine" });
    const theirs = await createClass(testDb, b, { name: "Theirs" });
    const [foreign] = await listAssignableTeachers(testDb, b);
    await expect(setClassTeachers(testDb, a, mine.id, [foreign.id])).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(setClassTeachers(testDb, a, theirs.id, [])).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("plans (platform admin)", () => {
  it("only platform admins can set a plan, and it's recorded as a security event", async () => {
    const { a, ownerA } = await twoPortals();
    const admin = await makeUser({ isPlatformAdmin: true });
    await expect(setTenantPlan(testDb, { userId: ownerA.id, isPlatformAdmin: false }, a.tenant.id, "ACTIVE")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await setTenantPlan(testDb, { userId: admin.id, isPlatformAdmin: true }, a.tenant.id, "ACTIVE");
    expect((await testDb.tenant.findUniqueOrThrow({ where: { id: a.tenant.id } })).subscriptionStatus).toBe("ACTIVE");
    const events = await listSecurityEvents(testDb, { userId: admin.id, isPlatformAdmin: true });
    expect(events.map((e) => e.action)).toContain("tenant.plan_changed");
    await expect(setTenantPlan(testDb, { userId: admin.id, isPlatformAdmin: true }, "missing", "ACTIVE")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
