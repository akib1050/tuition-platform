import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { runOrNotFound } from "@/lib/forms/run-action";
import { safeCallbackUrl } from "@/lib/safe-redirect";
import { openNotification } from "@/server/services/notifications";

/** Marks the notification read, then follows its (same-site) link. */
export default async function OpenNotificationPage(props: PageProps<"/p/[slug]/notifications/[notificationId]">) {
  const { slug, notificationId } = await props.params;
  const ctx = await requireTenant(slug);
  const link = await runOrNotFound(() => openNotification(db, ctx, notificationId));
  redirect(safeCallbackUrl(link, `/p/${slug}/notifications`));
}
