import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  acceptInvitation, createStudentInvitation, getInvitationPreview, revokeInvitation, INVITE_TTL_DAYS,
} from "@/server/services/invitations";
import {
  createStudent, getMyStudentProfile, listStudents, setStudentStatus, updateMyStudentProfile,
} from "@/server/services/students";
import { createClass, enrollStudents } from "@/server/services/classes";
import { updateStudentEditableFields } from "@/server/services/tenants";
import { resolveTenantAccess } from "@/server/services/tenant-access";
import { makeUserWithEmail, resetDb, testDb } from "../helpers/db";
import { ctxFor, twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

async function invitedStudent(email = "student@example.com") {
  const portals = await twoPortals();
  const student = await createStudent(testDb, portals.a, { fullName: "Sadia Islam", email });
  const { token, invitation } = await createStudentInvitation(testDb, portals.a, student.id, {});
  return { ...portals, student, token, invitation };
}

describe("student invitations", () => {
  it("stores only a hash of the token", async () => {
    const { token, invitation } = await invitedStudent();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(invitation.tokenHash).not.toContain(token);
  });

  it("activates the student when the invited email accepts", async () => {
    const { token, student } = await invitedStudent();
    const user = await makeUserWithEmail("student@example.com");
    expect((await getInvitationPreview(testDb, token))?.state).toBe("valid");

    const { tenantSlug } = await acceptInvitation(testDb, { token, userId: user.id, userEmail: "Student@Example.com" });
    expect(tenantSlug).toBe("tenant-a");
    const access = await resolveTenantAccess(testDb, user.id, "tenant-a");
    expect(access.ok && access.ctx.membership.role).toBe("STUDENT");
    expect((await testDb.studentProfile.findUniqueOrThrow({ where: { id: student.id } })).userId).toBe(user.id);
    expect((await getInvitationPreview(testDb, token))?.state).toBe("accepted");
  });

  it("rejects a different signed-in email", async () => {
    const { token } = await invitedStudent();
    const intruder = await makeUserWithEmail("someone-else@example.com");
    await expect(acceptInvitation(testDb, { token, userId: intruder.id, userEmail: intruder.email })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect((await resolveTenantAccess(testDb, intruder.id, "tenant-a")).ok).toBe(false);
  });

  it("is single-use", async () => {
    const { token } = await invitedStudent();
    const user = await makeUserWithEmail("student@example.com");
    await acceptInvitation(testDb, { token, userId: user.id, userEmail: user.email });
    await expect(acceptInvitation(testDb, { token, userId: user.id, userEmail: user.email })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("expires", async () => {
    const { token } = await invitedStudent();
    const user = await makeUserWithEmail("student@example.com");
    const later = new Date(Date.now() + (INVITE_TTL_DAYS + 1) * 86_400_000);
    expect((await getInvitationPreview(testDb, token, later))?.state).toBe("expired");
    await expect(acceptInvitation(testDb, { token, userId: user.id, userEmail: user.email }, later)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("re-inviting cancels the previous link; revoking cancels the current one", async () => {
    const { a, student, token: first } = await invitedStudent();
    const { token: second, invitation } = await createStudentInvitation(testDb, a, student.id, {});
    expect((await getInvitationPreview(testDb, first))?.state).toBe("revoked");
    expect((await listStudents(testDb, a)).items[0].account).toBe("invited");
    await revokeInvitation(testDb, a, invitation.id);
    expect((await getInvitationPreview(testDb, second))?.state).toBe("revoked");
  });

  it("another portal cannot invite, or revoke invitations for, my students", async () => {
    const { b, student, invitation } = await invitedStudent();
    await expect(createStudentInvitation(testDb, b, student.id, { email: "x@y.com" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(revokeInvitation(testDb, b, invitation.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("does not let a teacher of the portal become a student there with the same account", async () => {
    const { a, ownerA } = await twoPortals();
    const s = await createStudent(testDb, a, { fullName: "Self", email: ownerA.email! });
    const { token } = await createStudentInvitation(testDb, a, s.id, {});
    await expect(acceptInvitation(testDb, { token, userId: ownerA.id, userEmail: ownerA.email })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("returns nothing for unknown tokens", async () => {
    expect(await getInvitationPreview(testDb, "nope")).toBeNull();
  });
});

describe("student access and self-service", () => {
  async function activeStudent() {
    const ctxs = await invitedStudent();
    const user = await makeUserWithEmail("student@example.com");
    await acceptInvitation(testDb, { token: ctxs.token, userId: user.id, userEmail: user.email });
    return { ...ctxs, user, me: await ctxFor(user.id, "tenant-a") };
  }

  it("sees only their own profile and classes", async () => {
    const { a, me, student } = await activeStudent();
    const klass = await createClass(testDb, a, { name: "HSC Physics" });
    await enrollStudents(testDb, a, klass.id, [student.id]);
    const other = await createStudent(testDb, a, { fullName: "Classmate" });
    await enrollStudents(testDb, a, klass.id, [other.id]);

    const { profile } = await getMyStudentProfile(testDb, me);
    expect(profile.fullName).toBe("Sadia Islam");
    expect(profile.enrollments.map((e) => e.class.name)).toEqual(["HSC Physics"]);
    expect(JSON.stringify(profile)).not.toContain("Classmate");
  });

  it("is forbidden from staff operations", async () => {
    const { me } = await activeStudent();
    await expect(listStudents(testDb, me)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createStudent(testDb, me, { fullName: "Fake" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createClass(testDb, me, { name: "Fake" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("can edit only the fields the owner allows", async () => {
    const { a, me, student } = await activeStudent();
    await updateMyStudentProfile(testDb, me, { phone: "01700000000", address: "Dhaka", fullName: "Renamed" });
    let row = await testDb.studentProfile.findUniqueOrThrow({ where: { id: student.id } });
    expect(row).toMatchObject({ phone: "01700000000", address: null, fullName: "Sadia Islam" });

    await updateStudentEditableFields(testDb, a, ["address"]);
    await updateMyStudentProfile(testDb, me, { phone: "999", address: "Chattogram" });
    row = await testDb.studentProfile.findUniqueOrThrow({ where: { id: student.id } });
    expect(row).toMatchObject({ phone: "01700000000", address: "Chattogram" });
  });

  it("loses access when archived and regains it when reactivated", async () => {
    const { a, user, student } = await activeStudent();
    await setStudentStatus(testDb, a, student.id, "ARCHIVED");
    expect((await resolveTenantAccess(testDb, user.id, "tenant-a")).ok).toBe(false);
    await setStudentStatus(testDb, a, student.id, "ACTIVE");
    expect((await resolveTenantAccess(testDb, user.id, "tenant-a")).ok).toBe(true);
  });

  it("archiving cancels a pending invitation", async () => {
    const { a, student, token } = await invitedStudent();
    await setStudentStatus(testDb, a, student.id, "INACTIVE");
    expect((await getInvitationPreview(testDb, token))?.state).toBe("revoked");
  });
});
