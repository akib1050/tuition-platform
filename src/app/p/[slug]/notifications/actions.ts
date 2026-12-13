"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runOrNotFound } from "@/lib/forms/run-action";
import { safeCallbackUrl } from "@/lib/safe-redirect";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { markAllNotificationsRead, openNotification } from "@/server/services/notifications";

export async function markAllReadAction(slug: string) {
  const ctx = await requireTenant(slug);
  await markAllNotificationsRead(db, ctx);
  revalidatePath(`/p/${slug}`, "layout");
}

/** Mark read, refresh the header's unread badge, then follow the notification's link. */
export async function openNotificationAction(slug: string, id: string) {
  const ctx = await requireTenant(slug);
  const link = await runOrNotFound(() => openNotification(db, ctx, id));
  revalidatePath(`/p/${slug}`, "layout");
  redirect(safeCallbackUrl(link, `/p/${slug}/notifications`));
}
