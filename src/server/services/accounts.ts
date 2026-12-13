import type { Db } from "@/lib/db";
import { forbiddenError, notFoundError } from "@/server/errors";
import { writeAudit } from "./audit";
import type { PlatformActor } from "./platform-admin";

/** End every session of this user (all devices). */
export async function signOutEverywhere(db: Db, userId: string) {
  const { count } = await db.session.deleteMany({ where: { userId } });
  await writeAudit(db, { actorUserId: userId, action: "account.signed_out_everywhere", entityType: "User", entityId: userId, metadata: { sessions: count } });
  return count;
}

export async function findUserForAdmin(db: Db, actor: PlatformActor, email: string) {
  if (!actor.isPlatformAdmin) throw forbiddenError();
  const q = email.trim().toLowerCase();
  if (!q) return null;
  return db.user.findFirst({
    where: { email: { equals: q, mode: "insensitive" } },
    select: {
      id: true, email: true, name: true, isActive: true, isPlatformAdmin: true, createdAt: true,
      _count: { select: { sessions: true } },
      memberships: { select: { role: true, status: true, tenant: { select: { id: true, name: true, slug: true } } } },
    },
  });
}

/** Deactivate (and sign out) or reactivate an account. Admins can't deactivate themselves. */
export async function setUserActive(db: Db, actor: PlatformActor, userId: string, active: boolean) {
  if (!actor.isPlatformAdmin) throw forbiddenError();
  if (userId === actor.userId && !active) throw forbiddenError("You can't deactivate your own account.");
  await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, isActive: true } });
    if (!user) throw notFoundError("User not found");
    await tx.user.update({ where: { id: userId }, data: { isActive: active } });
    if (!active) await tx.session.deleteMany({ where: { userId } });
    await writeAudit(tx, {
      actorUserId: actor.userId, action: active ? "account.reactivated" : "account.deactivated", entityType: "User", entityId: userId,
    });
  });
}
