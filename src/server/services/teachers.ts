import { randomBytes } from "node:crypto";
import type { Db } from "@/lib/db";
import { idListSchema, inviteTeacherSchema } from "@/lib/validation/academic";
import { conflictError, forbiddenError, notFoundError, validationError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { hashToken, INVITE_TTL_DAYS } from "./invitations";
import { assertRole, type TenantContext } from "./tenant-access";

/**
 * Teachers in a portal. The owner invites them by email; accepting (with the invited address)
 * gives a TEACHER membership and a teacher profile. Teachers can do everything an owner can
 * except portal settings, data export and managing teachers (ADR 0010).
 */

export async function listStaff(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER");
  const tenantId = ctx.tenant.id;
  const [members, invitations] = await Promise.all([
    db.membership.findMany({
      where: { tenantId, role: { in: ["OWNER", "TEACHER"] } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        role: true, status: true, createdAt: true,
        user: {
          select: {
            id: true, email: true, name: true,
            teacherProfiles: {
              where: { tenantId },
              select: { displayName: true, _count: { select: { classes: { where: { class: { status: "ACTIVE" } } } } } },
            },
          },
        },
      },
    }),
    db.invitation.findMany({
      where: { tenantId, role: "TEACHER", acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, createdAt: true, expiresAt: true },
    }),
  ]);
  return {
    members: members.map((m) => ({
      userId: m.user.id,
      email: m.user.email,
      name: m.user.teacherProfiles[0]?.displayName ?? m.user.name ?? m.user.email,
      role: m.role,
      status: m.status,
      classCount: m.user.teacherProfiles[0]?._count.classes ?? 0,
      since: m.createdAt,
    })),
    invitations,
  };
}

/** Active teachers (and the owner) who can be assigned to a class. */
export async function listAssignableTeachers(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER", "TEACHER");
  const tenantId = ctx.tenant.id;
  return db.teacherProfile.findMany({
    where: { tenantId, isActive: true, user: { memberships: { some: { tenantId, status: "ACTIVE", role: { in: ["OWNER", "TEACHER"] } } } } },
    orderBy: { displayName: "asc" },
    select: { id: true, displayName: true },
  });
}

/** Create a single-use teacher invitation. Returns the raw token ONCE; only its hash is stored. */
export async function createTeacherInvitation(db: Db, ctx: TenantContext, input: { email?: string }, now = new Date()) {
  assertRole(ctx, "OWNER");
  const { email } = parseOrThrow(inviteTeacherSchema, { email: input.email ?? "" });
  return db.$transaction(async (tx) => {
    const tenantId = ctx.tenant.id;
    const existing = await tx.membership.findFirst({
      where: { tenantId, user: { email: { equals: email, mode: "insensitive" } } },
      select: { role: true, status: true },
    });
    if (existing?.role === "OWNER") throw conflictError("That's the portal owner's email.", { email: ["That's the portal owner's email."] });
    if (existing?.role === "STUDENT") {
      throw conflictError("That email belongs to a student in this portal. Teachers need a different email.", {
        email: ["That email belongs to a student in this portal. Teachers need a different email."],
      });
    }
    if (existing?.role === "TEACHER" && existing.status === "ACTIVE") {
      throw conflictError("That person is already a teacher here.", { email: ["That person is already a teacher here."] });
    }
    // One live invitation per email.
    await tx.invitation.updateMany({
      where: { tenantId, role: "TEACHER", email, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    const token = randomBytes(32).toString("base64url");
    const invitation = await tx.invitation.create({
      data: {
        tenantId, email, role: "TEACHER", tokenHash: hashToken(token), invitedById: ctx.userId,
        expiresAt: new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
      },
    });
    await writeAudit(tx, {
      tenantId, actorUserId: ctx.userId, action: "teacher.invited", entityType: "Invitation", entityId: invitation.id,
    });
    return { token, invitation };
  });
}

export async function revokeTeacherInvitation(db: Db, ctx: TenantContext, invitationId: string) {
  assertRole(ctx, "OWNER");
  await db.$transaction(async (tx) => {
    const res = await tx.invitation.updateMany({
      where: { id: invitationId, tenantId: ctx.tenant.id, role: "TEACHER", acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (res.count === 0) throw notFoundError("Invitation not found");
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "invitation.revoked", entityType: "Invitation", entityId: invitationId,
    });
  });
}

/** Turn a teacher's access off or back on. Never the owner, never yourself. */
export async function setTeacherActive(db: Db, ctx: TenantContext, userId: string, active: boolean) {
  assertRole(ctx, "OWNER");
  if (userId === ctx.userId) throw forbiddenError("You can't change your own access.");
  await db.$transaction(async (tx) => {
    const tenantId = ctx.tenant.id;
    const membership = await tx.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      select: { id: true, role: true, status: true },
    });
    if (!membership || membership.role !== "TEACHER") throw notFoundError("Teacher not found");
    const status = active ? "ACTIVE" : "DISABLED";
    if (membership.status === status) return;
    await tx.membership.update({ where: { id: membership.id }, data: { status } });
    await tx.teacherProfile.updateMany({ where: { tenantId, userId }, data: { isActive: active } });
    await writeAudit(tx, {
      tenantId, actorUserId: ctx.userId, action: active ? "teacher.reactivated" : "teacher.disabled",
      entityType: "Membership", entityId: membership.id,
    });
  });
}

/** Replace the teachers of a class. Every id must be an active teacher profile in this portal. */
export async function setClassTeachers(db: Db, ctx: TenantContext, classId: string, teacherIds: string[]) {
  assertRole(ctx, "OWNER", "TEACHER");
  const ids = teacherIds.length ? [...new Set(parseOrThrow(idListSchema, teacherIds))] : [];
  await db.$transaction(async (tx) => {
    const tenantId = ctx.tenant.id;
    const klass = await tx.class.findFirst({ where: { id: classId, tenantId }, select: { id: true } });
    if (!klass) throw notFoundError("Class not found");
    if (ids.length) {
      const found = await tx.teacherProfile.count({ where: { tenantId, id: { in: ids }, isActive: true } });
      if (found !== ids.length) throw validationError({ teacherIds: ["Some selected teachers aren't active teachers of this portal."] });
    }
    await tx.classTeacher.deleteMany({ where: { tenantId, classId: klass.id } });
    if (ids.length) {
      await tx.classTeacher.createMany({ data: ids.map((teacherId) => ({ tenantId, classId: klass.id, teacherId })) });
    }
    await writeAudit(tx, {
      tenantId, actorUserId: ctx.userId, action: "class.teachers_updated", entityType: "Class", entityId: klass.id,
      metadata: { teacherIds: ids },
    });
  });
}
