import type { Db } from "@/lib/db";
import { Prisma, type RecordStatus } from "@/generated/prisma/client";
import { classSchema, idListSchema, type ClassInput } from "@/lib/validation/academic";
import { conflictError, notFoundError, validationError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

const NAME_TAKEN = "A class with this name already exists for that session.";
const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

async function assertNameFree(
  tx: Prisma.TransactionClient, tenantId: string, name: string, academicSession: string, exceptId?: string,
) {
  const clash = await tx.class.findFirst({
    where: {
      tenantId, academicSession: { equals: academicSession, mode: "insensitive" },
      name: { equals: name, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}),
    },
    select: { id: true },
  });
  if (clash) throw conflictError(NAME_TAKEN, { name: [NAME_TAKEN] });
}

export async function listClasses(db: Db, ctx: TenantContext, { status = "ACTIVE" as RecordStatus | "ALL" } = {}) {
  assertRole(ctx, "OWNER", "TEACHER");
  const classes = await db.class.findMany({
    where: { tenantId: ctx.tenant.id, ...(status === "ALL" ? {} : { status }) },
    orderBy: [{ status: "asc" }, { academicSession: "desc" }, { name: "asc" }],
    select: {
      id: true, name: true, academicSession: true, schedule: true, status: true, startDate: true, endDate: true,
      subjects: { select: { subject: { select: { id: true, name: true } } } },
      teachers: { select: { teacher: { select: { displayName: true } } } },
      _count: { select: { enrollments: { where: { status: "ACTIVE" } } } },
    },
  });
  return classes.map(({ subjects, teachers, _count, ...c }) => ({
    ...c,
    subjects: subjects.map((s) => s.subject),
    teachers: teachers.map((t) => t.teacher.displayName),
    studentCount: _count.enrollments,
  }));
}

export async function getClass(db: Db, ctx: TenantContext, classId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  const klass = await db.class.findFirst({
    where: { id: classId, tenantId: ctx.tenant.id },
    include: {
      subjects: { select: { subject: { select: { id: true, name: true, status: true } } } },
      teachers: { select: { teacher: { select: { id: true, displayName: true } } } },
      enrollments: {
        where: { status: "ACTIVE" },
        orderBy: { student: { fullName: "asc" } },
        select: {
          id: true, enrolledAt: true,
          student: { select: { id: true, fullName: true, studentCode: true, status: true, userId: true } },
        },
      },
    },
  });
  if (!klass) throw notFoundError("Class not found");
  return klass;
}

/** Active students in this tenant not currently enrolled in the class. */
export async function listEnrollableStudents(db: Db, ctx: TenantContext, classId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.studentProfile.findMany({
    where: {
      tenantId: ctx.tenant.id,
      status: "ACTIVE",
      enrollments: { none: { classId, status: "ACTIVE" } },
    },
    orderBy: { fullName: "asc" },
    select: { id: true, fullName: true, studentCode: true },
    take: 500,
  });
}

async function assertSubjectsInTenant(tx: Prisma.TransactionClient, tenantId: string, subjectIds: string[]) {
  if (subjectIds.length === 0) return;
  const found = await tx.subject.count({ where: { tenantId, id: { in: subjectIds } } });
  if (found !== new Set(subjectIds).size) throw validationError({ subjectIds: ["Choose subjects from your portal."] });
}

export async function createClass(db: Db, ctx: TenantContext, input: ClassInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const { subjectIds, ...data } = parseOrThrow(classSchema, input);
  try {
    return await db.$transaction(async (tx) => {
      await assertSubjectsInTenant(tx, ctx.tenant.id, subjectIds);
      await assertNameFree(tx, ctx.tenant.id, data.name, data.academicSession);
      const klass = await tx.class.create({ data: { ...data, tenantId: ctx.tenant.id } });
      if (subjectIds.length) {
        await tx.classSubject.createMany({
          data: [...new Set(subjectIds)].map((subjectId) => ({ tenantId: ctx.tenant.id, classId: klass.id, subjectId })),
        });
      }
      // The creator teaches the class by default.
      const teacher = await tx.teacherProfile.findUnique({
        where: { tenantId_userId: { tenantId: ctx.tenant.id, userId: ctx.userId } },
        select: { id: true },
      });
      if (teacher) await tx.classTeacher.create({ data: { tenantId: ctx.tenant.id, classId: klass.id, teacherId: teacher.id } });
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "class.created",
        entityType: "Class", entityId: klass.id, metadata: { name: klass.name },
      });
      return klass;
    });
  } catch (e) {
    if (isUnique(e)) throw conflictError(NAME_TAKEN, { name: [NAME_TAKEN] });
    throw e;
  }
}

export async function updateClass(db: Db, ctx: TenantContext, classId: string, input: ClassInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const { subjectIds, ...data } = parseOrThrow(classSchema, input);
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.class.findFirst({ where: { id: classId, tenantId: ctx.tenant.id }, select: { id: true } });
      if (!existing) throw notFoundError("Class not found");
      await assertSubjectsInTenant(tx, ctx.tenant.id, subjectIds);
      await assertNameFree(tx, ctx.tenant.id, data.name, data.academicSession, existing.id);
      const klass = await tx.class.update({ where: { id: existing.id }, data });
      await tx.classSubject.deleteMany({ where: { tenantId: ctx.tenant.id, classId: klass.id } });
      if (subjectIds.length) {
        await tx.classSubject.createMany({
          data: [...new Set(subjectIds)].map((subjectId) => ({ tenantId: ctx.tenant.id, classId: klass.id, subjectId })),
        });
      }
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "class.updated", entityType: "Class", entityId: klass.id,
      });
      return klass;
    });
  } catch (e) {
    if (isUnique(e)) throw conflictError(NAME_TAKEN, { name: [NAME_TAKEN] });
    throw e;
  }
}

export async function setClassStatus(db: Db, ctx: TenantContext, classId: string, status: RecordStatus) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const res = await tx.class.updateMany({ where: { id: classId, tenantId: ctx.tenant.id }, data: { status } });
    if (res.count === 0) throw notFoundError("Class not found");
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: `class.${status === "ACTIVE" ? "restored" : "archived"}`,
      entityType: "Class", entityId: classId,
    });
  });
}

// ───────────── Enrolment ─────────────

export async function enrollStudents(db: Db, ctx: TenantContext, classId: string, studentIds: string[]) {
  assertRole(ctx, "OWNER", "TEACHER");
  const ids = [...new Set(parseOrThrow(idListSchema, studentIds))];
  return db.$transaction(async (tx) => {
    const klass = await tx.class.findFirst({ where: { id: classId, tenantId: ctx.tenant.id }, select: { id: true, status: true } });
    if (!klass) throw notFoundError("Class not found");
    if (klass.status !== "ACTIVE") throw conflictError("This class is archived. Restore it before enrolling students.");

    const students = await tx.studentProfile.findMany({
      where: { tenantId: ctx.tenant.id, id: { in: ids }, status: "ACTIVE" },
      select: { id: true },
    });
    if (students.length !== ids.length) {
      throw validationError({ studentIds: ["Some selected students are not active students of this portal."] });
    }
    for (const { id } of students) {
      await tx.enrollment.upsert({
        where: { classId_studentId: { classId: klass.id, studentId: id } },
        create: { tenantId: ctx.tenant.id, classId: klass.id, studentId: id },
        update: { status: "ACTIVE", enrolledAt: new Date(), leftAt: null },
      });
    }
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "enrollment.added",
      entityType: "Class", entityId: klass.id, metadata: { studentIds: ids },
    });
    return students.length;
  });
}

export async function dropEnrollment(db: Db, ctx: TenantContext, classId: string, studentId: string) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const res = await tx.enrollment.updateMany({
      where: { tenantId: ctx.tenant.id, classId, studentId, status: "ACTIVE" },
      data: { status: "DROPPED", leftAt: new Date() },
    });
    if (res.count === 0) throw notFoundError("Enrolment not found");
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "enrollment.dropped",
      entityType: "Class", entityId: classId, metadata: { studentId },
    });
  });
}
