import { Badge, PageHeader, formatDate } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { listStaff } from "@/server/services/teachers";
import { inviteTeacherAction, revokeTeacherInviteAction, setTeacherActiveAction } from "./actions";
import { TeacherInviteForm } from "./teacher-invite-form";

export const metadata = { title: "Teachers" };

export default async function TeachersPage(props: PageProps<"/p/[slug]/teachers">) {
  const t = await getT();
  const { slug } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER");
  const { members, invitations } = await listStaff(db, ctx);
  const tz = ctx.tenant.timeZone;

  return (
    <div className="max-w-4xl">
      <PageHeader title={t("Teachers")}
        description={t("Teachers can manage students, classes, attendance, exams and results. Only you can change settings, export data and manage teachers.")} />

      <section className="card mb-6 space-y-3">
        <h2 className="font-medium">{t("Invite a teacher")}</h2>
        <TeacherInviteForm action={inviteTeacherAction.bind(null, slug)} />
      </section>

      <section className="card mb-6 overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{t("Name")}</th>
              <th className="px-4 py-3">{t("Role")}</th>
              <th className="px-4 py-3">{t("Classes")}</th>
              <th className="px-4 py-3">{t("Status")}</th>
              <th className="px-4 py-3"><span className="sr-only">{t("Actions")}</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {members.map((m) => (
              <tr key={m.userId}>
                <td className="px-4 py-3">
                  <p className="font-medium">{m.name}</p>
                  <p className="text-xs text-slate-500">{m.email}</p>
                </td>
                <td className="px-4 py-3">{m.role === "OWNER" ? t("Owner") : t("Teacher")}</td>
                <td className="px-4 py-3 tabular-nums">{m.classCount}</td>
                <td className="px-4 py-3">
                  <Badge tone={m.status === "ACTIVE" ? "green" : "slate"}>{m.status === "ACTIVE" ? t("Active") : t("Access off")}</Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  {m.role === "TEACHER" && (
                    <form action={setTeacherActiveAction.bind(null, slug, m.userId, m.status !== "ACTIVE")}>
                      <SubmitButton className={m.status === "ACTIVE" ? "btn-danger btn-sm" : "btn-secondary btn-sm"} pendingText={t("Saving…")}>
                        {m.status === "ACTIVE" ? t("Turn off access") : t("Turn access back on")}
                      </SubmitButton>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {invitations.length > 0 && (
        <section className="card">
          <h2 className="font-medium">{t("Waiting to accept")}</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{i.email}{" "}<span className="text-xs text-slate-500">· {t("expires {date}", { date: formatDate(i.expiresAt, tz) })}</span></span>
                <form action={revokeTeacherInviteAction.bind(null, slug, i.id)}>
                  <SubmitButton className="btn-ghost btn-sm" pendingText={t("Cancelling…")}>{t("Cancel invite")}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
