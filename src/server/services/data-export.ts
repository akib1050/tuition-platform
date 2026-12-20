import type { Db } from "@/lib/db";
import { writeAudit } from "./audit";
import { assertRole, type TenantContext } from "./tenant-access";

/**
 * Everything a portal owner needs to leave or keep their own records: one JSON document.
 * Excludes secrets (sessions, OAuth tokens, invitation token hashes) and other tenants' data.
 */
export async function exportTenantData(db: Db, ctx: TenantContext) {
  assertRole(ctx, "OWNER");
  const where = { tenantId: ctx.tenant.id };
  const [tenant, members, students, subjects, classes, enrollments, sessions, records, exams, submissions, results, invitations, joinRequests, audit] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: ctx.tenant.id } }),
    db.membership.findMany({ where, select: { role: true, status: true, createdAt: true, user: { select: { name: true, email: true } } } }),
    db.studentProfile.findMany({ where, orderBy: { studentCode: "asc" } }),
    db.subject.findMany({ where }),
    db.class.findMany({ where, include: { subjects: { select: { subjectId: true } }, teachers: { select: { teacherId: true } } } }),
    db.enrollment.findMany({ where }),
    db.attendanceSession.findMany({ where, orderBy: { date: "asc" } }),
    db.attendanceRecord.findMany({ where, include: { changes: { select: { fromStatus: true, toStatus: true, changedById: true, changedAt: true } } } }),
    db.exam.findMany({ where, include: { questions: { orderBy: { position: "asc" }, include: { options: { orderBy: { position: "asc" } } } } } }),
    db.examSubmission.findMany({ where, include: { answers: true } }),
    db.result.findMany({ where }),
    db.invitation.findMany({ where, select: { email: true, role: true, studentId: true, createdAt: true, expiresAt: true, acceptedAt: true, revokedAt: true } }),
    db.joinRequest.findMany({ where, orderBy: { createdAt: "asc" }, omit: { pendingKey: true } }),
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 5000, select: { action: true, entityType: true, entityId: true, actorUserId: true, createdAt: true } }),
  ]);
  await writeAudit(db, { tenantId: ctx.tenant.id, actorUserId: ctx.userId, action: "tenant.exported", entityType: "Tenant", entityId: ctx.tenant.id });
  return {
    format: "tuitionhub-export",
    version: 1,
    exportedAt: new Date().toISOString(),
    tenant, members, students, subjects, classes, enrollments,
    attendance: { sessions, records },
    exams, submissions, results, invitations, joinRequests, auditLog: audit,
  };
}
