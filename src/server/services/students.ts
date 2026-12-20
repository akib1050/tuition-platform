import type { Db } from "@/lib/db";
import { Prisma, type StudentStatus } from "@/generated/prisma/client";
import {
  studentEditableFieldsSchema,
  studentSchema,
  studentSelfProfileSchema,
  type StudentInput,
} from "@/lib/validation/academic";
import { conflictError, notFoundError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

export const PAGE_SIZE = 20;

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

export type AccountState = "active" | "invited" | "none" | "disabled";

export interface ListStudentsQuery {
  q?: string;
  status?: StudentStatus | "ALL";
  classId?: string;
  page?: number;
}

export async function listStudents(db: Db, ctx: TenantContext, query: ListStudentsQuery = {}) {
  assertRole(ctx, "OWNER", "TEACHER");
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const q = query.q?.trim().slice(0, 100);
  const where: Prisma.StudentProfileWhereInput = {
    tenantId: ctx.tenant.id,
    ...(query.status && query.status !== "ALL" ? { status: query.status } : query.status === "ALL" ? {} : { status: { not: "ARCHIVED" } }),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { studentCode: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
          ],
        }
      : {}),
    ...(query.classId ? { enrollments: { some: { classId: query.classId, status: "ACTIVE" } } } : {}),
  };
  const [total, rows] = await Promise.all([
    db.studentProfile.count({ where }),
    db.studentProfile.findMany({
      where,
      orderBy: [{ status: "asc" }, { fullName: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, studentCode: true, fullName: true, email: true, phone: true, status: true, userId: true,
        enrollments: { where: { status: "ACTIVE" }, select: { class: { select: { id: true, name: true } } } },
        invitations: {
          where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true },
          take: 1,
        },
      },
    }),
  ]);
  return {
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    items: rows.map(({ invitations, enrollments, ...s }) => ({
      ...s,
      classes: enrollments.map((e) => e.class),
      account: accountState(s.userId, s.status, invitations.length > 0),
    })),
  };
}

function accountState(userId: string | null, status: StudentStatus, pendingInvite: boolean): AccountState {
  if (userId) return status === "ACTIVE" ? "active" : "disabled";
  return pendingInvite ? "invited" : "none";
}

export async function getStudent(db: Db, ctx: TenantContext, studentId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  const student = await db.studentProfile.findFirst({
    where: { id: studentId, tenantId: ctx.tenant.id },
    include: {
      user: { select: { email: true, image: true } },
      enrollments: {
        orderBy: { enrolledAt: "desc" },
        include: { class: { select: { id: true, name: true, academicSession: true, status: true } } },
      },
      invitations: {
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, email: true, createdAt: true, expiresAt: true, acceptedAt: true, revokedAt: true },
      },
    },
  });
  if (!student) throw notFoundError("Student not found");
  return student;
}

export async function nextStudentCode(tx: Prisma.TransactionClient, tenantId: string) {
  const rows = await tx.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(SUBSTRING("studentCode" FROM 3) AS INTEGER)) AS max
    FROM "StudentProfile"
    WHERE "tenantId" = ${tenantId} AND "studentCode" ~ '^S-[0-9]{1,9}$'`;
  const next = (rows[0]?.max ?? 0) + 1;
  return `S-${String(next).padStart(4, "0")}`;
}

const CODE_TAKEN = "This student ID is already used in your portal.";

export async function createStudent(db: Db, ctx: TenantContext, input: StudentInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(studentSchema, input);

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const studentCode = data.studentCode ?? (await nextStudentCode(tx, ctx.tenant.id));
        const student = await tx.studentProfile.create({
          data: {
            ...data,
            studentCode,
            joinedOn: data.joinedOn ?? undefined,
            tenantId: ctx.tenant.id,
          },
        });
        await writeAudit(tx, {
          tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "student.created",
          entityType: "StudentProfile", entityId: student.id, metadata: { studentCode },
        });
        return student;
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      // A user-chosen code clashed: report it. An auto-generated code raced: retry.
      if (data.studentCode) throw conflictError(CODE_TAKEN, { studentCode: [CODE_TAKEN] });
    }
  }
  throw conflictError("Could not allocate a student ID. Please try again.");
}

export async function updateStudent(db: Db, ctx: TenantContext, studentId: string, input: StudentInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(studentSchema, input);
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.studentProfile.findFirst({
        where: { id: studentId, tenantId: ctx.tenant.id },
        select: { id: true, studentCode: true },
      });
      if (!existing) throw notFoundError("Student not found");
      const student = await tx.studentProfile.update({
        where: { id: existing.id },
        data: { ...data, studentCode: data.studentCode ?? existing.studentCode, joinedOn: data.joinedOn ?? undefined },
      });
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "student.updated",
        entityType: "StudentProfile", entityId: student.id,
      });
      return student;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw conflictError(CODE_TAKEN, { studentCode: [CODE_TAKEN] });
    throw err;
  }
}

/**
 * ACTIVE / INACTIVE / ARCHIVED. Anything but ACTIVE disables the student's portal
 * access and cancels pending invitations; reactivating restores access.
 */
export async function setStudentStatus(db: Db, ctx: TenantContext, studentId: string, status: StudentStatus) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.$transaction(async (tx) => {
    const student = await tx.studentProfile.findFirst({
      where: { id: studentId, tenantId: ctx.tenant.id },
      select: { id: true, status: true, userId: true },
    });
    if (!student) throw notFoundError("Student not found");
    if (student.status === status) return;

    await tx.studentProfile.update({ where: { id: student.id }, data: { status } });
    if (student.userId) {
      await tx.membership.updateMany({
        where: { tenantId: ctx.tenant.id, userId: student.userId, role: "STUDENT" },
        data: { status: status === "ACTIVE" ? "ACTIVE" : "DISABLED" },
      });
    }
    if (status !== "ACTIVE") {
      await tx.invitation.updateMany({
        where: { tenantId: ctx.tenant.id, studentId: student.id, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: `student.status_${status.toLowerCase()}`,
      entityType: "StudentProfile", entityId: student.id, metadata: { from: student.status, to: status },
    });
  });
}

// ───────────── Student self-service ─────────────

export async function getMyStudentProfile(db: Db, ctx: TenantContext) {
  assertRole(ctx, "STUDENT");
  const [profile, tenant] = await Promise.all([
    db.studentProfile.findFirst({
      where: { tenantId: ctx.tenant.id, userId: ctx.userId },
      select: {
        id: true, studentCode: true, fullName: true, email: true, phone: true, guardianName: true,
        guardianPhone: true, address: true, dateOfBirth: true, joinedOn: true, status: true,
        enrollments: {
          where: { status: "ACTIVE", class: { status: "ACTIVE" } },
          orderBy: { enrolledAt: "asc" },
          select: {
            enrolledAt: true,
            class: {
              select: {
                id: true, name: true, academicSession: true, schedule: true,
                subjects: { select: { subject: { select: { name: true } } } },
                teachers: { select: { teacher: { select: { displayName: true } } } },
              },
            },
          },
        },
      },
    }),
    db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id }, select: { studentEditableFields: true } }),
  ]);
  if (!profile) throw notFoundError("Student profile not found");
  const editable = studentEditableFieldsSchema.catch([]).parse(tenant.studentEditableFields);
  return { profile, editableFields: editable };
}

/** Students may only change the fields their teacher has allowed in portal settings. */
export async function updateMyStudentProfile(db: Db, ctx: TenantContext, input: Record<string, unknown>) {
  const { profile, editableFields } = await getMyStudentProfile(db, ctx);
  const parsed = parseOrThrow(studentSelfProfileSchema, input);
  const data = Object.fromEntries(editableFields.map((f) => [f, parsed[f]]));
  if (Object.keys(data).length === 0) return profile;
  return db.$transaction(async (tx) => {
    const updated = await tx.studentProfile.update({ where: { id: profile.id }, data });
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "student.self_updated",
      entityType: "StudentProfile", entityId: profile.id, metadata: { fields: Object.keys(data) },
    });
    return updated;
  });
}
