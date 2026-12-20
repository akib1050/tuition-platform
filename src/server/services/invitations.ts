import { createHash, randomBytes } from "node:crypto";
import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { inviteSchema } from "@/lib/validation/academic";
import { conflictError, forbiddenError, notFoundError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

export const INVITE_TTL_DAYS = 7;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Create a single-use invitation for an existing student record.
 * Returns the raw token ONCE — only its hash is stored.
 */
export async function createStudentInvitation(
  db: Db,
  ctx: TenantContext,
  studentId: string,
  input: { email?: string | null },
  now = new Date(),
) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.$transaction(async (tx) => {
    const student = await tx.studentProfile.findFirst({
      where: { id: studentId, tenantId: ctx.tenant.id },
      select: { id: true, email: true, status: true, userId: true, fullName: true },
    });
    if (!student) throw notFoundError("Student not found");
    if (student.userId) throw conflictError("This student has already activated their account.");
    if (student.status !== "ACTIVE") throw conflictError("Reactivate this student before inviting them.");

    const { email } = parseOrThrow(inviteSchema, { email: input.email || student.email || "" });
    if (email !== student.email) {
      await tx.studentProfile.update({ where: { id: student.id }, data: { email } });
    }
    // Only one live invitation per student.
    await tx.invitation.updateMany({
      where: { tenantId: ctx.tenant.id, studentId: student.id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });

    const token = randomBytes(32).toString("base64url");
    const invitation = await tx.invitation.create({
      data: {
        tenantId: ctx.tenant.id,
        email,
        role: "STUDENT",
        studentId: student.id,
        tokenHash: hashToken(token),
        invitedById: ctx.userId,
        expiresAt: new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
      },
    });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "invitation.created",
      entityType: "Invitation", entityId: invitation.id, metadata: { studentId: student.id },
    });
    return { token, invitation, studentName: student.fullName };
  });
}

export async function revokeInvitation(db: Db, ctx: TenantContext, invitationId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const res = await tx.invitation.updateMany({
      where: { id: invitationId, tenantId: ctx.tenant.id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (res.count === 0) throw notFoundError("Invitation not found");
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "invitation.revoked",
      entityType: "Invitation", entityId: invitationId,
    });
  });
}

export type InvitationState = "valid" | "expired" | "revoked" | "accepted" | "unavailable";

/** Public lookup for the invite page. The token itself is the secret. */
export async function getInvitationPreview(db: Db, token: string, now = new Date()) {
  if (!token || token.length > 200) return null;
  const inv = await db.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      email: true, role: true, expiresAt: true, acceptedAt: true, revokedAt: true,
      tenant: { select: { name: true, slug: true, status: true } },
      student: { select: { fullName: true } },
    },
  });
  if (!inv) return null;
  const state: InvitationState = inv.acceptedAt
    ? "accepted"
    : inv.revokedAt
      ? "revoked"
      : inv.expiresAt <= now
        ? "expired"
        : inv.tenant.status !== "ACTIVE"
          ? "unavailable"
          : "valid";
  return { state, role: inv.role, email: inv.email, tenantName: inv.tenant.name, tenantSlug: inv.tenant.slug, studentName: inv.student?.fullName ?? null };
}

/**
 * Accept an invitation as the signed-in user. The user's verified email must match
 * the invited address — holding the link alone is not enough.
 */
export async function acceptInvitation(
  db: Db,
  args: { token: string; userId: string; userEmail: string | null | undefined },
  now = new Date(),
) {
  return db.$transaction(async (tx) => {
    const inv = await tx.invitation.findUnique({
      where: { tokenHash: hashToken(args.token) },
      include: { tenant: { select: { id: true, slug: true, status: true } } },
    });
    if (!inv) throw notFoundError("This invitation link is not valid.");
    if (inv.acceptedAt) throw conflictError("This invitation has already been used.");
    if (inv.revokedAt) throw conflictError("This invitation was cancelled. Ask your teacher for a new one.");
    if (inv.expiresAt <= now) throw conflictError("This invitation has expired. Ask your teacher for a new one.");
    if (inv.tenant.status !== "ACTIVE") throw conflictError("This portal is currently unavailable.");
    if (!args.userEmail || args.userEmail.toLowerCase() !== inv.email.toLowerCase()) {
      throw forbiddenError(`This invitation is for ${inv.email}. Sign in with that email address to accept it.`);
    }
    if (inv.role === "TEACHER") return acceptTeacher(tx, inv, args.userId, now);
    if (inv.role !== "STUDENT" || !inv.studentId) throw conflictError("Unsupported invitation.");

    const student = await tx.studentProfile.findFirst({
      where: { id: inv.studentId, tenantId: inv.tenantId },
      select: { id: true, userId: true, status: true },
    });
    if (!student || student.status !== "ACTIVE") throw conflictError("This student record is no longer active.");
    if (student.userId && student.userId !== args.userId) throw conflictError("This student record is already linked to another account.");

    const existingProfile = await tx.studentProfile.findFirst({
      where: { tenantId: inv.tenantId, userId: args.userId, NOT: { id: student.id } },
      select: { id: true },
    });
    if (existingProfile) throw conflictError("Your account is already linked to a different student in this portal.");

    const membership = await tx.membership.findUnique({
      where: { tenantId_userId: { tenantId: inv.tenantId, userId: args.userId } },
    });
    if (membership && membership.role !== "STUDENT") {
      throw conflictError("You are already a teacher in this portal. Use a different email for your student account.");
    }
    if (membership) {
      await tx.membership.update({ where: { id: membership.id }, data: { status: "ACTIVE" } });
    } else {
      await tx.membership.create({ data: { tenantId: inv.tenantId, userId: args.userId, role: "STUDENT", status: "ACTIVE" } });
    }
    await tx.studentProfile.update({ where: { id: student.id }, data: { userId: args.userId } });
    await tx.invitation.update({ where: { id: inv.id }, data: { acceptedAt: now, acceptedById: args.userId } });
    await writeAudit(tx, {
      tenantId: inv.tenantId, actorUserId: args.userId, action: "invitation.accepted",
      entityType: "Invitation", entityId: inv.id, metadata: { studentId: student.id },
    });
    return { tenantSlug: inv.tenant.slug };
  });
}

/** The teacher half of acceptInvitation: checks are already done, runs inside its transaction. */
async function acceptTeacher(
  tx: Prisma.TransactionClient,
  inv: { id: string; tenantId: string; email: string; tenant: { slug: string } },
  userId: string,
  now: Date,
) {
  const membership = await tx.membership.findUnique({
    where: { tenantId_userId: { tenantId: inv.tenantId, userId } },
    select: { id: true, role: true },
  });
  if (membership?.role === "STUDENT") {
    throw conflictError("You're a student in this portal. Ask the owner to invite a different email address as a teacher.");
  }
  if (membership?.role === "OWNER") throw conflictError("You already own this portal.");
  if (membership) {
    await tx.membership.update({ where: { id: membership.id }, data: { status: "ACTIVE" } });
  } else {
    await tx.membership.create({ data: { tenantId: inv.tenantId, userId, role: "TEACHER", status: "ACTIVE" } });
  }
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
  await tx.teacherProfile.upsert({
    where: { tenantId_userId: { tenantId: inv.tenantId, userId } },
    create: { tenantId: inv.tenantId, userId, displayName: user.name?.trim() || inv.email.split("@")[0] },
    update: { isActive: true },
  });
  await tx.invitation.update({ where: { id: inv.id }, data: { acceptedAt: now, acceptedById: userId } });
  await writeAudit(tx, {
    tenantId: inv.tenantId, actorUserId: userId, action: "teacher.joined", entityType: "Invitation", entityId: inv.id,
  });
  return { tenantSlug: inv.tenant.slug };
}
