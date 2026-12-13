import type { Db } from "@/lib/db";
import { teacherProfileSchema } from "@/lib/validation/academic";
import { notFoundError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

export async function getMyTeacherProfile(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER", "TEACHER");
  const profile = await db.teacherProfile.findUnique({
    where: { tenantId_userId: { tenantId: ctx.tenant.id, userId: ctx.userId } },
    select: {
      id: true, displayName: true, phone: true, bio: true,
      classes: { where: { class: { status: "ACTIVE" } }, select: { class: { select: { id: true, name: true } } } },
    },
  });
  if (!profile) throw notFoundError("Teacher profile not found");
  return profile;
}

export async function updateMyTeacherProfile(db: Db, ctx: TenantContext, input: unknown) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(teacherProfileSchema, input);
  return db.$transaction(async (tx) => {
    const profile = await tx.teacherProfile.upsert({
      where: { tenantId_userId: { tenantId: ctx.tenant.id, userId: ctx.userId } },
      create: { ...data, tenantId: ctx.tenant.id, userId: ctx.userId },
      update: data,
    });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "teacher.profile_updated",
      entityType: "TeacherProfile", entityId: profile.id,
    });
    return profile;
  });
}
