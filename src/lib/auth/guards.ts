import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveTenantAccess, type TenantContext } from "@/server/services/tenant-access";
import type { MembershipRole } from "@/generated/prisma/client";

export const getCurrentUser = cache(async () => {
  const session = await auth();
  // A deactivated account is treated as signed out everywhere.
  if (!session?.user || session.user.isActive === false) return null;
  return session.user;
});

export async function requireUser(callbackUrl = "/portals") {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return user;
}

/** Load the tenant for this request from the session + an ACTIVE membership, or 404. */
export const requireTenant = cache(async (slug: string): Promise<TenantContext> => {
  const user = await requireUser(`/p/${slug}`);
  const result = await resolveTenantAccess(db, user.id, slug);
  if (!result.ok) {
    if (result.reason === "suspended") redirect(`/suspended?portal=${encodeURIComponent(slug)}`);
    notFound();
  }
  return result.ctx;
});

export async function requireTenantRole(slug: string, ...roles: MembershipRole[]) {
  const ctx = await requireTenant(slug);
  if (!roles.includes(ctx.membership.role)) notFound();
  return ctx;
}

export async function requirePlatformAdmin() {
  const user = await requireUser("/admin");
  if (!user.isPlatformAdmin) notFound();
  return { userId: user.id, isPlatformAdmin: true as const, email: user.email };
}
