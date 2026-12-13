import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { listMyNotifications } from "@/server/services/notifications";
import { markAllReadAction, openNotificationAction } from "./actions";
import { CheckCheck } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Notifications" };

const ICON: Record<string, string> = {
  "exam.published": "📝", "exam.rescheduled": "🕒", "exam.cancelled": "✖", "exam.submitted": "✅",
  "result.published": "🎓", "result.updated": "✏️",
};

export default async function NotificationsPage(props: PageProps<"/p/[slug]/notifications">) {
  const t = await getT();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenant(slug);
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const data = await listMyNotifications(db, ctx, { page });
  const base = `/p/${slug}/notifications`;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("Notifications")} description={data.unread ? t("{n} unread", { n: data.unread }) : t("You're all caught up.")}
        actions={data.unread > 0 ? (
          <form action={markAllReadAction.bind(null, slug)}><SubmitButton className="btn-secondary"><CheckCheck />{t("Mark all as read")}</SubmitButton></form>
        ) : undefined} />
      {data.items.length === 0 ? (
        <EmptyState title={t("No notifications yet")} body={t("You'll be told here about new exams, results and other updates.")} />
      ) : (
        <ul className="card divide-y divide-slate-100 p-0">
          {data.items.map((n) => (
            <li key={n.id}>
              <form action={openNotificationAction.bind(null, slug, n.id)}>
              <button type="submit" className={`flex w-full gap-3 px-5 py-4 text-left hover:bg-slate-50 ${n.readAt ? "" : "bg-brand-50/50"}`}>
                <span aria-hidden className="text-lg">{ICON[n.type] ?? "🔔"}</span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm ${n.readAt ? "text-slate-700" : "font-semibold text-slate-900"}`}>
                    {!n.readAt && <span className="sr-only">{t("Unread:")}{" "}</span>}{n.title}
                  </p>
                  {n.body && <p className="mt-0.5 text-sm text-slate-600">{n.body}</p>}
                  <p className="mt-1 text-xs text-slate-500">{formatDateTime(n.createdAt, ctx.tenant.timeZone)}</p>
                </div>
                {!n.readAt && <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
              </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {data.pageCount > 1 && (
        <nav aria-label={t("Pagination")} className="mt-4 flex justify-between text-sm">
          {data.page > 1 ? <Link href={`${base}?page=${data.page - 1}`} className="btn-secondary btn-sm">{t("Newer")}</Link> : <span />}
          {data.page < data.pageCount && <Link href={`${base}?page=${data.page + 1}`} className="btn-secondary btn-sm">{t("Older")}</Link>}
        </nav>
      )}
    </div>
  );
}
