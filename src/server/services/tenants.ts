import type { Db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import {
  createTenantSchema,
  slugSchema,
  updateTenantSettingsSchema,
  type CreateTenantInput,
  type UpdateTenantSettingsInput,
} from "@/lib/validation/tenant";
import { conflictError, validationError } from "@/server/errors";
import { fieldErrorsOf, parseOrThrow } from "@/server/validation";
import { studentEditableFieldsSchema } from "@/lib/validation/academic";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

const SLUG_TAKEN = "That portal address is already taken. Please choose another.";


export async function isSlugAvailable(db: Db, rawSlug: string) {
  const parsed = slugSchema.safeParse(rawSlug);
  if (!parsed.success) return { available: false, reason: parsed.error.issues[0]?.message };
  const existing = await db.tenant.findUnique({ where: { slug: parsed.data }, select: { id: true } });
  return existing ? { available: false, reason: SLUG_TAKEN } : { available: true as const };
}

/**
 * Create a tenant, its OWNER membership, the owner's teacher profile and an
 * audit entry in ONE transaction — a failure leaves nothing behind.
 */
export async function createTenantWithOwner(db: Db, ownerUserId: string, input: CreateTenantInput) {
  const parsed = createTenantSchema.safeParse(input);
  if (!parsed.success) throw validationError(fieldErrorsOf(parsed.error));
  const { ownerDisplayName, slug, name, contactEmail, contactPhone, country, timeZone, language, description, address } =
    parsed.data;
  const data = { slug, name, contactEmail, contactPhone, country, timeZone, language, description, address };

  try {
    return await db.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: { ...data, termsAcceptedAt: new Date() },
      });
      await tx.membership.create({
        data: { tenantId: tenant.id, userId: ownerUserId, role: "OWNER", status: "ACTIVE" },
      });
      await tx.teacherProfile.create({
        data: { tenantId: tenant.id, userId: ownerUserId, displayName: ownerDisplayName },
      });
      await writeAudit(tx, {
        tenantId: tenant.id,
        actorUserId: ownerUserId,
        action: "tenant.created",
        entityType: "Tenant",
        entityId: tenant.id,
        metadata: { slug: tenant.slug, name: tenant.name },
      });
      return tenant;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw conflictError(SLUG_TAKEN, { slug: [SLUG_TAKEN] });
    }
    throw err;
  }
}

/** Portals the user can enter (active memberships only). */
export async function listPortalsForUser(db: Db, userId: string) {
  const memberships = await db.membership.findMany({
    where: { userId, status: "ACTIVE" },
    select: {
      role: true,
      tenant: { select: { id: true, name: true, slug: true, status: true, brandColor: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return memberships.map((m) => ({ role: m.role, ...m.tenant }));
}

/** Settings for the current tenant. Scoped by the trusted context, never by client input. */
export async function getTenantSettings(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER");
  return db.tenant.findUniqueOrThrow({
    where: { id: ctx.tenant.id },
    select: {
      name: true, slug: true, contactEmail: true, contactPhone: true, country: true,
      timeZone: true, language: true, description: true, address: true,
      brandColor: true, logoUrl: true, createdAt: true,
    },
  });
}

export async function updateTenantSettings(db: Db, ctx: TenantContext, input: UpdateTenantSettingsInput) {
  assertRole(ctx, "OWNER");
  const parsed = updateTenantSettingsSchema.safeParse(input);
  if (!parsed.success) throw validationError(fieldErrorsOf(parsed.error));

  return db.$transaction(async (tx) => {
    const tenant = await tx.tenant.update({ where: { id: ctx.tenant.id }, data: parsed.data });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id,
      actorUserId: ctx.userId,
      action: "tenant.settings_updated",
      entityType: "Tenant",
      entityId: ctx.tenant.id,
      metadata: { fields: Object.keys(parsed.data) },
    });
    return tenant;
  });
}

export async function getStudentEditableFields(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER");
  const t = await db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id }, select: { studentEditableFields: true } });
  return studentEditableFieldsSchema.catch([]).parse(t.studentEditableFields);
}

export async function updateStudentEditableFields(db: Db, ctx: TenantContext, fields: unknown) {
  assertRole(ctx, "OWNER");
  const parsed = parseOrThrow(studentEditableFieldsSchema, fields);
  await db.$transaction(async (tx) => {
    await tx.tenant.update({ where: { id: ctx.tenant.id }, data: { studentEditableFields: [...new Set(parsed)] } });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "tenant.student_fields_updated",
      entityType: "Tenant", entityId: ctx.tenant.id, metadata: { fields: parsed },
    });
  });
}

/** Numbers for the staff dashboard. Every query is filtered by tenantId. */
export async function getTenantOverview(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER", "TEACHER");
  const now = new Date();
  const [teachers, students, studentsWithAccount, classes, pendingInvites, recentStudents, recentActivity] = await Promise.all([
    db.membership.count({ where: { tenantId: ctx.tenant.id, role: { in: ["OWNER", "TEACHER"] }, status: "ACTIVE" } }),
    db.studentProfile.count({ where: { tenantId: ctx.tenant.id, status: "ACTIVE" } }),
    db.studentProfile.count({ where: { tenantId: ctx.tenant.id, status: "ACTIVE", userId: { not: null } } }),
    db.class.findMany({
      where: { tenantId: ctx.tenant.id, status: "ACTIVE" },
      orderBy: { name: "asc" },
      take: 6,
      select: { id: true, name: true, academicSession: true, _count: { select: { enrollments: { where: { status: "ACTIVE" } } } } },
    }),
    db.invitation.count({ where: { tenantId: ctx.tenant.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } } }),
    db.studentProfile.findMany({
      where: { tenantId: ctx.tenant.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, fullName: true, studentCode: true, createdAt: true },
    }),
    db.auditLog.findMany({
      where: { tenantId: ctx.tenant.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, action: true, createdAt: true, actor: { select: { name: true, email: true } } },
    }),
  ]);
  const classCount = await db.class.count({ where: { tenantId: ctx.tenant.id, status: "ACTIVE" } });
  const subjectCount = await db.subject.count({ where: { tenantId: ctx.tenant.id, status: "ACTIVE" } });
  return {
    teachers, students, studentsWithAccount, pendingInvites, classCount, subjectCount,
    classes: classes.map(({ _count, ...c }) => ({ ...c, studentCount: _count.enrollments })),
    recentStudents, recentActivity,
  };
}
