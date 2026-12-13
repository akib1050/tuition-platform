import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { notFoundError } from "@/server/errors";
import type { TenantContext } from "./tenant-access";

type Tx = Pick<Prisma.TransactionClient, "notification" | "studentProfile">;

export interface NotificationInput {
  type: string;
  title: string;
  body?: string;
  link?: string;
}

/**
 * Create in-app notifications. Always tenant-scoped and per user. Keep marks and other
 * private details out of title/body — those may also be emailed.
 */
export async function notifyUsers(tx: Tx, tenantId: string, userIds: (string | null | undefined)[], n: NotificationInput) {
  const ids = [...new Set(userIds.filter((x): x is string => Boolean(x)))];
  if (ids.length === 0) return 0;
  const res = await tx.notification.createMany({
    data: ids.map((userId) => ({ tenantId, userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link ?? null })),
  });
  return res.count;
}

/** Notify every active student (with an account) actively enrolled in a class. */
export async function notifyClassStudents(tx: Tx, tenantId: string, classId: string, n: NotificationInput) {
  const students = await tx.studentProfile.findMany({
    where: {
      tenantId, status: "ACTIVE", userId: { not: null },
      enrollments: { some: { classId, status: "ACTIVE" } },
    },
    select: { userId: true },
  });
  return notifyUsers(tx, tenantId, students.map((s) => s.userId), n);
}

const PAGE = 30;

export async function listMyNotifications(db: Db, ctx: TenantContext, { page = 1 } = {}) {
  const where = { tenantId: ctx.tenant.id, userId: ctx.userId };
  const [total, unread, items] = await Promise.all([
    db.notification.count({ where }),
    db.notification.count({ where: { ...where, readAt: null } }),
    db.notification.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (Math.max(1, page) - 1) * PAGE, take: PAGE,
      select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
    }),
  ]);
  return { total, unread, items, page, pageCount: Math.max(1, Math.ceil(total / PAGE)) };
}

export function unreadCount(db: Db, ctx: TenantContext) {
  return db.notification.count({ where: { tenantId: ctx.tenant.id, userId: ctx.userId, readAt: null } });
}

export async function markNotificationRead(db: Db, ctx: TenantContext, id: string) {
  const res = await db.notification.updateMany({
    where: { id, tenantId: ctx.tenant.id, userId: ctx.userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (res.count === 0) {
    const exists = await db.notification.count({ where: { id, tenantId: ctx.tenant.id, userId: ctx.userId } });
    if (!exists) throw notFoundError("Notification not found");
  }
}

export async function markAllNotificationsRead(db: Db, ctx: TenantContext) {
  await db.notification.updateMany({ where: { tenantId: ctx.tenant.id, userId: ctx.userId, readAt: null }, data: { readAt: new Date() } });
}

/** Look up a notification's link for the current user (so "open" can mark it read first). */
export async function openNotification(db: Db, ctx: TenantContext, id: string) {
  const n = await db.notification.findFirst({ where: { id, tenantId: ctx.tenant.id, userId: ctx.userId }, select: { id: true, link: true, readAt: true } });
  if (!n) throw notFoundError("Notification not found");
  if (!n.readAt) await db.notification.update({ where: { id: n.id }, data: { readAt: new Date() } });
  return n.link;
}
