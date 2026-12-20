import type { Db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import {
  approveJoinRequestSchema,
  joinRequestSchema,
  rejectJoinRequestSchema,
  type ApproveJoinRequestInput,
  type JoinRequestInput,
} from "@/lib/validation/academic";
import { conflictError, forbiddenError, notFoundError, validationError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { notifyUsers } from "./notifications";
import { nextStudentCode } from "./students";
import { assertRole, type TenantContext } from "./tenant-access";

/**
 * Student self-registration. A signed-in user asks to join a portal that allows it;
 * an owner or teacher approves (creating or linking the student record) or rejects.
 *
 * The requester has no membership yet, so the public functions here take the portal
 * slug and the session user — never a tenant id — and look the portal up themselves.
 */

const pendingKey = (tenantId: string, userId: string) => `${tenantId}:${userId}`;

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

export interface Requester {
  userId: string;
  /** Verified sign-in email from the session. */
  email: string | null | undefined;
}

export type JoinPageState =
  | { kind: "member" }
  | { kind: "disabled" }
  | { kind: "pending"; request: { fullName: string; createdAt: Date } }
  | { kind: "open"; lastRejection: { reason: string | null; decidedAt: Date | null } | null };

/**
 * What the public join page should show. Returns null when the portal doesn't exist,
 * isn't active, or isn't taking requests — the page shows the same "not found" for all three,
 * so the join link never reveals more than the sign-in page already does.
 */
export async function getJoinPage(db: Db, slug: string, userId: string | null) {
  const tenant = await db.tenant.findFirst({
    where: { slug, status: "ACTIVE" },
    select: { id: true, slug: true, name: true, description: true, logoUrl: true, brandColor: true, allowJoinRequests: true },
  });
  if (!tenant) return null;
  const { id: tenantId, allowJoinRequests, ...portal } = tenant;

  let state: JoinPageState | null = null;
  if (userId) {
    const membership = await db.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      select: { status: true },
    });
    if (membership) {
      state = { kind: membership.status === "ACTIVE" ? "member" : "disabled" };
    } else {
      const latest = await db.joinRequest.findFirst({
        where: { tenantId, userId, status: { in: ["PENDING", "REJECTED"] } },
        orderBy: { createdAt: "desc" },
        select: { status: true, fullName: true, createdAt: true, rejectionReason: true, decidedAt: true },
      });
      state =
        latest?.status === "PENDING"
          ? { kind: "pending", request: { fullName: latest.fullName, createdAt: latest.createdAt } }
          : { kind: "open", lastRejection: latest ? { reason: latest.rejectionReason, decidedAt: latest.decidedAt } : null };
    }
  }
  // Closed to new requests: members and people already waiting still see their status.
  if (!allowJoinRequests && (!state || state.kind === "open")) return null;
  return { portal, state };
}

/** Portals where this user has a request waiting, newest first (for the "my portals" page). */
export function listMyPendingJoinRequests(db: Db, userId: string) {
  return db.joinRequest.findMany({
    where: { userId, status: "PENDING", tenant: { status: "ACTIVE" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, tenant: { select: { name: true, slug: true } } },
  });
}

export async function submitJoinRequest(db: Db, slug: string, requester: Requester, input: JoinRequestInput) {
  const data = parseOrThrow(joinRequestSchema, input);
  const email = requester.email?.trim().toLowerCase();
  if (!email) throw forbiddenError("Your account has no email address. Sign in with an email address to request to join.");

  try {
    return await db.$transaction(async (tx) => {
      const tenant = await tx.tenant.findFirst({
        where: { slug, status: "ACTIVE", allowJoinRequests: true },
        select: { id: true, slug: true, name: true },
      });
      if (!tenant) throw notFoundError("This portal isn't accepting join requests.");

      const membership = await tx.membership.findUnique({
        where: { tenantId_userId: { tenantId: tenant.id, userId: requester.userId } },
        select: { status: true },
      });
      if (membership?.status === "ACTIVE") throw conflictError("You're already a member of this portal.");
      if (membership) throw conflictError("Your access to this portal is turned off. Contact your teacher.");

      const request = await tx.joinRequest.create({
        data: {
          ...data,
          tenantId: tenant.id,
          userId: requester.userId,
          email,
          pendingKey: pendingKey(tenant.id, requester.userId),
        },
      });

      const staff = await tx.membership.findMany({
        where: { tenantId: tenant.id, status: "ACTIVE", role: { in: ["OWNER", "TEACHER"] } },
        select: { userId: true },
      });
      await notifyUsers(tx, tenant.id, staff.map((m) => m.userId), {
        type: "join_request.created",
        title: `${data.fullName} asked to join as a student`,
        body: "Open Join requests to approve or reject.",
        link: `/p/${tenant.slug}/students/requests`,
      });
      await writeAudit(tx, {
        tenantId: tenant.id, actorUserId: requester.userId, action: "join_request.created",
        entityType: "JoinRequest", entityId: request.id,
      });
      return { request, tenant };
    });
  } catch (err) {
    // pendingKey is unique: a second open request from the same person (even a double-click race).
    if (isUniqueViolation(err)) throw conflictError("You already have a request waiting for approval.");
    throw err;
  }
}

export async function cancelMyJoinRequest(db: Db, slug: string, userId: string) {
  await db.$transaction(async (tx) => {
    const request = await tx.joinRequest.findFirst({
      where: { userId, status: "PENDING", tenant: { slug } },
      select: { id: true, tenantId: true },
    });
    if (!request) throw notFoundError("You have no request waiting for this portal.");
    await tx.joinRequest.update({
      where: { id: request.id },
      data: { status: "CANCELLED", pendingKey: null, decidedAt: new Date(), decidedById: userId },
    });
    await writeAudit(tx, {
      tenantId: request.tenantId, actorUserId: userId, action: "join_request.cancelled",
      entityType: "JoinRequest", entityId: request.id,
    });
  });
}

// ───────────── Staff side ─────────────

export function countPendingJoinRequests(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.joinRequest.count({ where: { tenantId: ctx.tenant.id, status: "PENDING" } });
}

/**
 * Pending requests (oldest first), each with any unlinked student records sharing its email,
 * so a teacher who already added the student can link instead of creating a duplicate.
 * Also the 20 most recent decisions, for reference.
 */
export async function listJoinRequests(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER", "TEACHER");
  const tenantId = ctx.tenant.id;
  const [pending, recent] = await Promise.all([
    db.joinRequest.findMany({
      where: { tenantId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 200,
      select: {
        id: true, email: true, fullName: true, phone: true, guardianName: true, guardianPhone: true,
        message: true, createdAt: true,
      },
    }),
    db.joinRequest.findMany({
      where: { tenantId, status: { in: ["APPROVED", "REJECTED"] } },
      orderBy: { decidedAt: "desc" },
      take: 20,
      select: {
        id: true, fullName: true, email: true, status: true, decidedAt: true, rejectionReason: true,
        student: { select: { id: true, studentCode: true } },
      },
    }),
  ]);
  const emails = [...new Set(pending.map((r) => r.email))];
  const matches = emails.length
    ? await db.studentProfile.findMany({
        where: { tenantId, userId: null, status: "ACTIVE", email: { in: emails, mode: "insensitive" } },
        select: { id: true, studentCode: true, fullName: true, email: true },
        orderBy: { studentCode: "asc" },
      })
    : [];
  return {
    pending: pending.map((r) => ({
      ...r,
      matches: matches.filter((m) => m.email?.toLowerCase() === r.email.toLowerCase()),
    })),
    recent,
  };
}

async function loadPending(tx: Prisma.TransactionClient, ctx: TenantContext, requestId: string) {
  const request = await tx.joinRequest.findFirst({ where: { id: requestId, tenantId: ctx.tenant.id } });
  if (!request) throw notFoundError("Join request not found");
  if (request.status !== "PENDING") throw conflictError("This request has already been dealt with.");
  return request;
}

/**
 * Approve: create (or link) the student record, give the user an ACTIVE student membership,
 * optionally enrol them in classes — all in one transaction.
 */
export async function approveJoinRequest(db: Db, ctx: TenantContext, requestId: string, input: ApproveJoinRequestInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(approveJoinRequestSchema, input);
  const classIds = [...new Set(data.classIds)];

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const request = await loadPending(tx, ctx, requestId);
        const tenantId = ctx.tenant.id;

        const membership = await tx.membership.findUnique({
          where: { tenantId_userId: { tenantId, userId: request.userId } },
          select: { id: true },
        });
        if (membership) throw conflictError("This person is already a member of your portal. Reject the request instead.");

        let studentId: string;
        let studentCode: string;
        if (data.linkStudentId) {
          const existing = await tx.studentProfile.findFirst({
            where: { id: data.linkStudentId, tenantId, userId: null, status: "ACTIVE" },
            select: { id: true, studentCode: true },
          });
          if (!existing) {
            throw validationError({ linkStudentId: ["Choose an active student record that isn't linked to an account yet."] });
          }
          await tx.studentProfile.update({ where: { id: existing.id }, data: { userId: request.userId } });
          // The student is activated now; any invitation still waiting for them is moot.
          await tx.invitation.updateMany({
            where: { tenantId, studentId: existing.id, acceptedAt: null, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          studentId = existing.id;
          studentCode = existing.studentCode;
        } else {
          studentCode = await nextStudentCode(tx, tenantId);
          const created = await tx.studentProfile.create({
            data: {
              tenantId, userId: request.userId, studentCode,
              fullName: request.fullName, email: request.email, phone: request.phone,
              guardianName: request.guardianName, guardianPhone: request.guardianPhone,
            },
            select: { id: true },
          });
          studentId = created.id;
          await writeAudit(tx, {
            tenantId, actorUserId: ctx.userId, action: "student.created",
            entityType: "StudentProfile", entityId: studentId, metadata: { studentCode, joinRequestId: request.id },
          });
        }

        await tx.membership.create({ data: { tenantId, userId: request.userId, role: "STUDENT", status: "ACTIVE" } });

        if (classIds.length) {
          const classes = await tx.class.findMany({
            where: { tenantId, id: { in: classIds }, status: "ACTIVE" },
            select: { id: true },
          });
          if (classes.length !== classIds.length) {
            throw validationError({ classIds: ["Some selected classes aren't active classes of this portal."] });
          }
          for (const { id: classId } of classes) {
            await tx.enrollment.upsert({
              where: { classId_studentId: { classId, studentId } },
              create: { tenantId, classId, studentId },
              update: { status: "ACTIVE", enrolledAt: new Date(), leftAt: null },
            });
            await writeAudit(tx, {
              tenantId, actorUserId: ctx.userId, action: "enrollment.added",
              entityType: "Class", entityId: classId, metadata: { studentIds: [studentId] },
            });
          }
        }

        await tx.joinRequest.update({
          where: { id: request.id },
          data: { status: "APPROVED", pendingKey: null, studentId, decidedById: ctx.userId, decidedAt: new Date() },
        });
        await notifyUsers(tx, tenantId, [request.userId], {
          type: "join_request.approved",
          title: `Welcome to ${ctx.tenant.name}`,
          body: "Your request to join was approved. Your classes, exams and results are now in your portal.",
          link: `/p/${ctx.tenant.slug}`,
        });
        await writeAudit(tx, {
          tenantId, actorUserId: ctx.userId, action: "join_request.approved",
          entityType: "JoinRequest", entityId: request.id,
          metadata: { studentId, linked: Boolean(data.linkStudentId), classIds },
        });
        return { studentId, studentCode };
      });
    } catch (err) {
      // Only an auto-generated student ID can race; anything else is a real error.
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw conflictError("Could not allocate a student ID. Please try again.");
}

export async function rejectJoinRequest(db: Db, ctx: TenantContext, requestId: string, input: { reason?: string }) {
  assertRole(ctx, "OWNER", "TEACHER");
  const { reason } = parseOrThrow(rejectJoinRequestSchema, input);
  return db.$transaction(async (tx) => {
    const request = await loadPending(tx, ctx, requestId);
    await tx.joinRequest.update({
      where: { id: request.id },
      data: { status: "REJECTED", pendingKey: null, rejectionReason: reason, decidedById: ctx.userId, decidedAt: new Date() },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "join_request.rejected",
      entityType: "JoinRequest", entityId: request.id,
    });
    return { email: request.email, fullName: request.fullName, reason };
  });
}

// ───────────── Owner setting ─────────────

export async function getJoinSettings(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER");
  const t = await db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id }, select: { allowJoinRequests: true } });
  return t;
}

export async function setAllowJoinRequests(db: Db, ctx: TenantContext, allow: boolean) {
  assertRole(ctx, "OWNER");
  await db.$transaction(async (tx) => {
    await tx.tenant.update({ where: { id: ctx.tenant.id }, data: { allowJoinRequests: allow } });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId,
      action: allow ? "tenant.join_requests_enabled" : "tenant.join_requests_disabled",
      entityType: "Tenant", entityId: ctx.tenant.id,
    });
  });
}
