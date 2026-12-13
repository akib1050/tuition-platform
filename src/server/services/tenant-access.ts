import type { Db } from "@/lib/db";
import type { MembershipRole } from "@/generated/prisma/client";
import { forbiddenError } from "@/server/errors";

/**
 * Trusted tenant context. Only ever built on the server from the authenticated
 * user id + an ACTIVE membership. Never construct it from client input.
 */
export interface TenantContext {
  readonly userId: string;
  readonly tenant: {
    id: string;
    slug: string;
    name: string;
    timeZone: string;
    brandColor: string | null;
    logoUrl: string | null;
  };
  readonly membership: { id: string; role: MembershipRole };
}

export type TenantAccessResult =
  | { ok: true; ctx: TenantContext }
  | { ok: false; reason: "not_found" | "suspended" };

/**
 * Resolve whether `userId` may enter the portal at `slug`.
 * Non-members get "not_found" — we never reveal whether another tenant exists.
 */
export async function resolveTenantAccess(
  db: Db,
  userId: string,
  slug: string,
): Promise<TenantAccessResult> {
  const membership = await db.membership.findFirst({
    where: { userId, status: "ACTIVE", tenant: { slug }, user: { isActive: true } },
    select: {
      id: true,
      role: true,
      tenant: {
        select: {
          id: true, slug: true, name: true, status: true,
          timeZone: true, brandColor: true, logoUrl: true,
        },
      },
    },
  });
  if (!membership) return { ok: false, reason: "not_found" };
  const { status, ...tenant } = membership.tenant;
  if (status !== "ACTIVE") return { ok: false, reason: "suspended" };
  return {
    ok: true,
    ctx: { userId, tenant, membership: { id: membership.id, role: membership.role } },
  };
}

export function hasRole(ctx: TenantContext, ...roles: MembershipRole[]) {
  return roles.includes(ctx.membership.role);
}

export function assertRole(ctx: TenantContext, ...roles: MembershipRole[]) {
  if (!hasRole(ctx, ...roles)) throw forbiddenError();
}
