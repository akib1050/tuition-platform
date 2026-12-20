import type { Db } from "@/lib/db";
import type { SubscriptionStatus, TenantStatus } from "@/generated/prisma/client";
import { forbiddenError, notFoundError } from "@/server/errors";
import { writeAudit } from "./audit";

export interface PlatformActor {
  userId: string;
  isPlatformAdmin: boolean;
}

function assertPlatformAdmin(actor: PlatformActor) {
  if (!actor.isPlatformAdmin) throw forbiddenError();
}

/**
 * Operational view of tenants. Deliberately returns counts and owner contact only —
 * no student, attendance or exam data (least privilege).
 */
export async function listTenantsForAdmin(db: Db, actor: PlatformActor) {
  assertPlatformAdmin(actor);
  const tenants = await db.tenant.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true, name: true, slug: true, status: true, subscriptionStatus: true, createdAt: true,
      _count: { select: { memberships: true } },
      memberships: {
        where: { role: "OWNER" },
        take: 1,
        select: { user: { select: { email: true, name: true } } },
      },
    },
  });
  return tenants.map(({ memberships, _count, ...t }) => ({
    ...t,
    memberCount: _count.memberships,
    owner: memberships[0]?.user ?? null,
  }));
}

export async function setTenantStatus(db: Db, actor: PlatformActor, tenantId: string, status: TenantStatus) {
  assertPlatformAdmin(actor);
  return db.$transaction(async (tx) => {
    const existing = await tx.tenant.findUnique({ where: { id: tenantId }, select: { status: true } });
    if (!existing) throw notFoundError("Tenant not found");
    if (existing.status === status) return;
    await tx.tenant.update({ where: { id: tenantId }, data: { status } });
    await writeAudit(tx, {
      tenantId,
      actorUserId: actor.userId,
      action: status === "SUSPENDED" ? "tenant.suspended" : "tenant.reactivated",
      entityType: "Tenant",
      entityId: tenantId,
      metadata: { from: existing.status, to: status },
    });
  });
}

/**
 * Set a portal's plan by hand, until online payments exist. It's a record for the platform team:
 * nothing in the app is limited by plan yet.
 */
export async function setTenantPlan(db: Db, actor: PlatformActor, tenantId: string, plan: SubscriptionStatus) {
  assertPlatformAdmin(actor);
  return db.$transaction(async (tx) => {
    const existing = await tx.tenant.findUnique({ where: { id: tenantId }, select: { subscriptionStatus: true } });
    if (!existing) throw notFoundError("Tenant not found");
    if (existing.subscriptionStatus === plan) return;
    await tx.tenant.update({ where: { id: tenantId }, data: { subscriptionStatus: plan } });
    await writeAudit(tx, {
      tenantId, actorUserId: actor.userId, action: "tenant.plan_changed", entityType: "Tenant", entityId: tenantId,
      metadata: { from: existing.subscriptionStatus, to: plan },
    });
  });
}

export async function getPlatformStats(db: Db, actor: PlatformActor) {
  assertPlatformAdmin(actor);
  const [tenants, activeTenants, users] = await Promise.all([
    db.tenant.count(),
    db.tenant.count({ where: { status: "ACTIVE" } }),
    db.user.count(),
  ]);
  return { tenants, activeTenants, users };
}

/** Grant platform-admin to allow-listed emails (bootstrap via PLATFORM_ADMIN_EMAILS). */
export function isAllowlistedAdmin(email: string | null | undefined, allowlist = process.env.PLATFORM_ADMIN_EMAILS) {
  if (!email || !allowlist) return false;
  const wanted = allowlist.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return wanted.includes(email.toLowerCase());
}

/**
 * Platform-admin rights on this request. The allowlist is the source of truth: the stored flag
 * only counts while the email is still listed, so removing someone from PLATFORM_ADMIN_EMAILS
 * revokes access at once, including on sessions that are already open.
 */
export function hasPlatformAdminAccess(
  user: { email?: string | null; isPlatformAdmin?: boolean | null },
  allowlist = process.env.PLATFORM_ADMIN_EMAILS,
) {
  return Boolean(user.isPlatformAdmin) && isAllowlistedAdmin(user.email, allowlist);
}

// ───────────── Usage analytics (counts only — never academic content) ─────────────

const DAY = 86_400_000;

export async function getPlatformUsage(db: Db, actor: PlatformActor, now = new Date()) {
  assertPlatformAdmin(actor);
  const since = new Date(now.getTime() - 30 * DAY);
  const [tenants, activeTenants30, users, students, exams30, submissions30, attendance30, newTenants30, joinRequests30, signupsByWeek] = await Promise.all([
    db.tenant.count(),
    db.auditLog.groupBy({ by: ["tenantId"], where: { tenantId: { not: null }, createdAt: { gte: since } } }).then((r) => r.length),
    db.user.count(),
    db.studentProfile.count({ where: { status: "ACTIVE" } }),
    db.exam.count({ where: { status: { in: ["PUBLISHED", "CLOSED"] }, startsAt: { gte: since } } }),
    db.examSubmission.count({ where: { startedAt: { gte: since } } }),
    db.attendanceRecord.count({ where: { createdAt: { gte: since } } }),
    db.tenant.count({ where: { createdAt: { gte: since } } }),
    db.joinRequest.count({ where: { createdAt: { gte: since } } }),
    db.$queryRaw<{ week: Date; count: bigint }[]>`
      SELECT date_trunc('week', "createdAt") AS week, COUNT(*)::bigint AS count
      FROM "Tenant" WHERE "createdAt" >= ${new Date(now.getTime() - 12 * 7 * DAY)}
      GROUP BY 1 ORDER BY 1`,
  ]);
  return {
    tenants, activeTenants30, users, students, exams30, submissions30, attendance30, newTenants30, joinRequests30,
    signupsByWeek: signupsByWeek.map((r) => ({ week: r.week.toISOString().slice(0, 10), count: Number(r.count) })),
  };
}

export async function getTenantForAdmin(db: Db, actor: PlatformActor, tenantId: string) {
  assertPlatformAdmin(actor);
  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: {
      id: true, name: true, slug: true, status: true, subscriptionStatus: true, country: true, timeZone: true, createdAt: true, contactEmail: true,
      allowJoinRequests: true,
      memberships: { where: { role: { in: ["OWNER", "TEACHER"] } }, select: { role: true, status: true, user: { select: { email: true, name: true } } } },
      _count: { select: { studentProfiles: true, classes: true, exams: true, attendanceSessions: true, examSubmissions: true, memberships: true } },
    },
  });
  if (!tenant) throw notFoundError("Tenant not found");
  const [lastActivity, recent, pendingJoinRequests] = await Promise.all([
    db.auditLog.findFirst({ where: { tenantId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    // Action names and times only: no metadata, which could include personal details.
    db.auditLog.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 25, select: { id: true, action: true, createdAt: true } }),
    // A count only: who is asking is the portal's business, but a pile-up can signal spam.
    db.joinRequest.count({ where: { tenantId, status: "PENDING" } }),
  ]);
  return { ...tenant, lastActivity: lastActivity?.createdAt ?? null, recent, pendingJoinRequests };
}

const SECURITY_ACTIONS = ["account.deactivated", "account.reactivated", "account.signed_out_everywhere", "tenant.suspended", "tenant.reactivated", "tenant.plan_changed", "tenant.exported", "result.corrected", "invitation.revoked", "exam.cancelled"];

export async function listSecurityEvents(db: Db, actor: PlatformActor) {
  assertPlatformAdmin(actor);
  return db.auditLog.findMany({
    where: { action: { in: SECURITY_ACTIONS } },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, action: true, createdAt: true, tenant: { select: { name: true, slug: true } }, actor: { select: { email: true } } },
  });
}
