import type { Db } from "@/lib/db";
import { Prisma, type RecordStatus } from "@/generated/prisma/client";
import { subjectSchema, type SubjectInput } from "@/lib/validation/academic";
import { conflictError, notFoundError } from "@/server/errors";
import { parseOrThrow } from "@/server/validation";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

const NAME_TAKEN = "A subject with this name already exists.";
const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

async function assertNameFree(tx: Prisma.TransactionClient, tenantId: string, name: string, exceptId?: string) {
  const clash = await tx.subject.findFirst({
    where: { tenantId, name: { equals: name, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw conflictError(NAME_TAKEN, { name: [NAME_TAKEN] });
}

export async function listSubjects(db: Db, ctx: TenantContext, { includeArchived = false } = {}) {
  assertRole(ctx, "OWNER", "TEACHER");
  return db.subject.findMany({
    where: { tenantId: ctx.tenant.id, ...(includeArchived ? {} : { status: "ACTIVE" }) },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    select: { id: true, name: true, code: true, status: true, _count: { select: { classes: true } } },
  });
}

export async function createSubject(db: Db, ctx: TenantContext, input: SubjectInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(subjectSchema, input);
  try {
    return await db.$transaction(async (tx) => {
      await assertNameFree(tx, ctx.tenant.id, data.name);
      const subject = await tx.subject.create({ data: { ...data, tenantId: ctx.tenant.id } });
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "subject.created",
        entityType: "Subject", entityId: subject.id, metadata: { name: subject.name },
      });
      return subject;
    });
  } catch (e) {
    if (isUnique(e)) throw conflictError(NAME_TAKEN, { name: [NAME_TAKEN] });
    throw e;
  }
}

export async function updateSubject(db: Db, ctx: TenantContext, subjectId: string, input: SubjectInput) {
  assertRole(ctx, "OWNER", "TEACHER");
  const data = parseOrThrow(subjectSchema, input);
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.subject.findFirst({ where: { id: subjectId, tenantId: ctx.tenant.id }, select: { id: true } });
      if (!existing) throw notFoundError("Subject not found");
      await assertNameFree(tx, ctx.tenant.id, data.name, existing.id);
      const subject = await tx.subject.update({ where: { id: existing.id }, data });
      await writeAudit(tx, {
        tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "subject.updated", entityType: "Subject", entityId: subject.id,
      });
      return subject;
    });
  } catch (e) {
    if (isUnique(e)) throw conflictError(NAME_TAKEN, { name: [NAME_TAKEN] });
    throw e;
  }
}

export async function setSubjectStatus(db: Db, ctx: TenantContext, subjectId: string, status: RecordStatus) {
  assertRole(ctx, "OWNER", "TEACHER");
  await db.$transaction(async (tx) => {
    const res = await tx.subject.updateMany({ where: { id: subjectId, tenantId: ctx.tenant.id }, data: { status } });
    if (res.count === 0) throw notFoundError("Subject not found");
    await writeAudit(tx, {
      tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: `subject.${status === "ACTIVE" ? "restored" : "archived"}`,
      entityType: "Subject", entityId: subjectId,
    });
  });
}
