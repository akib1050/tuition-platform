import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  approveJoinRequest, cancelMyJoinRequest, countPendingJoinRequests, getJoinPage, listJoinRequests,
  listMyPendingJoinRequests, rejectJoinRequest, setAllowJoinRequests, submitJoinRequest,
} from "@/server/services/join-requests";
import { createStudent, getMyStudentProfile } from "@/server/services/students";
import { createClass } from "@/server/services/classes";
import { createStudentInvitation, getInvitationPreview } from "@/server/services/invitations";
import { resolveTenantAccess } from "@/server/services/tenant-access";
import { makeUserWithEmail, resetDb, testDb } from "../helpers/db";
import { ctxFor, twoPortals } from "../helpers/tenants";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

const details = { fullName: "Rafi Ahmed", phone: "01711111111", guardianName: "Karim Ahmed", message: "HSC 2027 Physics" };

async function openPortals() {
  const portals = await twoPortals();
  await setAllowJoinRequests(testDb, portals.a, true);
  const applicant = await makeUserWithEmail("rafi@example.com");
  const requester = { userId: applicant.id, email: applicant.email };
  return { ...portals, applicant, requester };
}

async function submitted() {
  const ctx = await openPortals();
  const { request } = await submitJoinRequest(testDb, "tenant-a", ctx.requester, details);
  return { ...ctx, request };
}

describe("asking to join", () => {
  it("is closed until the owner turns it on", async () => {
    const { a } = await twoPortals();
    const user = await makeUserWithEmail("rafi@example.com");
    expect(await getJoinPage(testDb, "tenant-a", user.id)).toBeNull();
    await expect(submitJoinRequest(testDb, "tenant-a", { userId: user.id, email: user.email }, details))
      .rejects.toMatchObject({ code: "NOT_FOUND" });

    await setAllowJoinRequests(testDb, a, true);
    expect((await getJoinPage(testDb, "tenant-a", user.id))?.state).toEqual({ kind: "open", lastRejection: null });
  });

  it("only owners can change the setting", async () => {
    const { request, a } = await submitted();
    const teacher = await makeUserWithEmail("teacher@example.com");
    await testDb.membership.create({ data: { tenantId: a.tenant.id, userId: teacher.id, role: "TEACHER" } });
    const t = await ctxFor(teacher.id, "tenant-a");
    await expect(setAllowJoinRequests(testDb, t, false)).rejects.toMatchObject({ code: "FORBIDDEN" });
    // ...but teachers can decide requests.
    await approveJoinRequest(testDb, t, request.id, {});
  });

  it("creates a pending request that takes the email from the session, not the form", async () => {
    const { request } = await submitted();
    expect(request).toMatchObject({ status: "PENDING", email: "rafi@example.com", fullName: "Rafi Ahmed" });
    const page = await getJoinPage(testDb, "tenant-a", request.userId);
    expect(page?.state?.kind).toBe("pending");
  });

  it("gives no portal access while pending", async () => {
    const { applicant } = await submitted();
    expect((await resolveTenantAccess(testDb, applicant.id, "tenant-a")).ok).toBe(false);
  });

  it("allows only one open request per person per portal", async () => {
    const { requester } = await submitted();
    await expect(submitJoinRequest(testDb, "tenant-a", requester, details)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("validates the details", async () => {
    const { requester } = await openPortals();
    await expect(submitJoinRequest(testDb, "tenant-a", requester, { fullName: " " })).rejects.toMatchObject({
      code: "VALIDATION", fieldErrors: { fullName: expect.any(Array) },
    });
  });

  it("refuses people who are already members, including the owner", async () => {
    const { ownerA } = await openPortals();
    await expect(submitJoinRequest(testDb, "tenant-a", { userId: ownerA.id, email: ownerA.email }, details))
      .rejects.toMatchObject({ code: "CONFLICT" });
    expect((await getJoinPage(testDb, "tenant-a", ownerA.id))?.state).toEqual({ kind: "member" });
  });

  it("requires an email on the account", async () => {
    const { applicant } = await openPortals();
    await expect(submitJoinRequest(testDb, "tenant-a", { userId: applicant.id, email: null }, details))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("can be cancelled by the student, then asked again", async () => {
    const { requester } = await submitted();
    await cancelMyJoinRequest(testDb, "tenant-a", requester.userId);
    expect((await getJoinPage(testDb, "tenant-a", requester.userId))?.state?.kind).toBe("open");
    await submitJoinRequest(testDb, "tenant-a", requester, details);
  });

  it("notifies the portal's staff", async () => {
    const { ownerA, ownerB } = await submitted();
    const notes = await testDb.notification.findMany({ where: { type: "join_request.created" } });
    expect(notes.map((n) => n.userId)).toEqual([ownerA.id]);
    expect(notes.map((n) => n.userId)).not.toContain(ownerB.id);
  });

  it("still shows a waiting request after the owner closes joining", async () => {
    const { a, requester } = await submitted();
    await setAllowJoinRequests(testDb, a, false);
    expect((await getJoinPage(testDb, "tenant-a", requester.userId))?.state?.kind).toBe("pending");
    expect(await listMyPendingJoinRequests(testDb, requester.userId)).toHaveLength(1);
  });
});

describe("approving and rejecting", () => {
  it("approval creates the student, grants access and enrols in chosen classes", async () => {
    const { a, request, applicant } = await submitted();
    const klass = await createClass(testDb, a, { name: "HSC Physics" });
    expect(await countPendingJoinRequests(testDb, a)).toBe(1);

    const { studentCode } = await approveJoinRequest(testDb, a, request.id, { classIds: [klass.id] });
    expect(studentCode).toBe("S-0001");

    const me = await ctxFor(applicant.id, "tenant-a");
    expect(me.membership.role).toBe("STUDENT");
    const { profile } = await getMyStudentProfile(testDb, me);
    expect(profile).toMatchObject({ fullName: "Rafi Ahmed", email: "rafi@example.com", phone: "01711111111", guardianName: "Karim Ahmed" });
    expect(profile.enrollments.map((e) => e.class.name)).toEqual(["HSC Physics"]);
    expect(await countPendingJoinRequests(testDb, a)).toBe(0);
    expect(await testDb.notification.count({ where: { userId: applicant.id, type: "join_request.approved" } })).toBe(1);
    expect((await getJoinPage(testDb, "tenant-a", applicant.id))?.state).toEqual({ kind: "member" });
  });

  it("can link to a student record the teacher already added, and cancels that record's invite", async () => {
    const { a, request, applicant } = await submitted();
    const existing = await createStudent(testDb, a, { fullName: "Rafi A.", email: "RAFI@example.com" });
    const { token } = await createStudentInvitation(testDb, a, existing.id, {});

    const list = await listJoinRequests(testDb, a);
    expect(list.pending[0].matches.map((m) => m.id)).toEqual([existing.id]);

    await approveJoinRequest(testDb, a, request.id, { linkStudentId: existing.id });
    const row = await testDb.studentProfile.findUniqueOrThrow({ where: { id: existing.id } });
    expect(row.userId).toBe(applicant.id);
    expect(await testDb.studentProfile.count({ where: { tenantId: a.tenant.id } })).toBe(1);
    expect((await getInvitationPreview(testDb, token))?.state).toBe("revoked");
  });

  it("rejects a class that isn't active and leaves the request pending", async () => {
    const { a, request } = await submitted();
    await expect(approveJoinRequest(testDb, a, request.id, { classIds: ["nope"] })).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await countPendingJoinRequests(testDb, a)).toBe(1);
    expect(await testDb.studentProfile.count()).toBe(0);
  });

  it("rejection records the reason, shows it to the student, and lets them ask again", async () => {
    const { a, request, requester } = await submitted();
    await rejectJoinRequest(testDb, a, request.id, { reason: "Batch is full" });
    expect((await resolveTenantAccess(testDb, requester.userId, "tenant-a")).ok).toBe(false);
    const page = await getJoinPage(testDb, "tenant-a", requester.userId);
    expect(page?.state).toMatchObject({ kind: "open", lastRejection: { reason: "Batch is full" } });
    await submitJoinRequest(testDb, "tenant-a", requester, details);
  });

  it("a request is decided only once", async () => {
    const { a, request } = await submitted();
    await approveJoinRequest(testDb, a, request.id, {});
    await expect(rejectJoinRequest(testDb, a, request.id, {})).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(approveJoinRequest(testDb, a, request.id, {})).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("students cannot see or decide requests", async () => {
    const { a, request } = await submitted();
    await approveJoinRequest(testDb, a, request.id, {});
    const other = await makeUserWithEmail("second@example.com");
    const { request: second } = await submitJoinRequest(testDb, "tenant-a", { userId: other.id, email: other.email }, details);
    const me = await ctxFor(request.userId, "tenant-a");
    await expect(listJoinRequests(testDb, me)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(approveJoinRequest(testDb, me, second.id, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(rejectJoinRequest(testDb, me, second.id, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("writes an audit entry for each step", async () => {
    const { a, request } = await submitted();
    await approveJoinRequest(testDb, a, request.id, {});
    const actions = (await testDb.auditLog.findMany({ where: { tenantId: a.tenant.id }, select: { action: true } })).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining([
      "tenant.join_requests_enabled", "join_request.created", "student.created", "join_request.approved",
    ]));
  });
});

describe("tenant isolation", () => {
  it("another portal cannot list, approve or reject my requests", async () => {
    const { b, request } = await submitted();
    expect((await listJoinRequests(testDb, b)).pending).toEqual([]);
    expect(await countPendingJoinRequests(testDb, b)).toBe(0);
    await expect(approveJoinRequest(testDb, b, request.id, {})).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(rejectJoinRequest(testDb, b, request.id, {})).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await resolveTenantAccess(testDb, request.userId, "tenant-b")).ok).toBe(false);
  });

  it("cannot link a request to another portal's student or enrol into another portal's class", async () => {
    const { b, a, request } = await submitted();
    const foreignStudent = await createStudent(testDb, b, { fullName: "Other", email: "rafi@example.com" });
    const foreignClass = await createClass(testDb, b, { name: "B class" });

    expect((await listJoinRequests(testDb, a)).pending[0].matches).toEqual([]);
    await expect(approveJoinRequest(testDb, a, request.id, { linkStudentId: foreignStudent.id }))
      .rejects.toMatchObject({ code: "VALIDATION" });
    await expect(approveJoinRequest(testDb, a, request.id, { classIds: [foreignClass.id] }))
      .rejects.toMatchObject({ code: "VALIDATION" });
    expect((await testDb.studentProfile.findUniqueOrThrow({ where: { id: foreignStudent.id } })).userId).toBeNull();
  });

  it("a request to one portal says nothing about, and grants nothing in, another", async () => {
    const { b, requester } = await submitted();
    await setAllowJoinRequests(testDb, b, true);
    expect((await getJoinPage(testDb, "tenant-b", requester.userId))?.state?.kind).toBe("open");
    await cancelMyJoinRequest(testDb, "tenant-a", requester.userId);
    await expect(cancelMyJoinRequest(testDb, "tenant-b", requester.userId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
