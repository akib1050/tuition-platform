import { PageHeader } from "@/components/ui";
import { StatusPill } from "@/components/attendance-ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { dbToDate, formatIsoDate } from "@/lib/dates";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getRecordHistory } from "@/server/services/attendance";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Attendance edit history" };

export default async function RecordHistoryPage(props: PageProps<"/p/[slug]/attendance/records/[recordId]">) {
  const t = await getT();
  const { slug, recordId } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const history = await runOrNotFound(() => getRecordHistory(db, ctx, recordId));
  const record = await db.attendanceRecord.findFirstOrThrow({
    where: { id: recordId, tenantId: ctx.tenant.id },
    select: { student: { select: { fullName: true } }, session: { select: { date: true, classId: true, class: { select: { name: true } } } } },
  });
  const date = dbToDate(record.session.date);
  const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.tenant.timeZone });
  return (
    <div className="max-w-2xl">
      <PageHeader title={t("Edit history")}
        back={{ href: `/p/${slug}/attendance/take?class=${record.session.classId}&date=${date}`, label: `${record.session.class.name} · ${formatIsoDate(date)}` }}
        description={`${record.student.fullName} — every change is kept and can't be edited.`} />
      <ol className="card space-y-4">
        {history.map((h, i) => (
          <li key={h.id} className="flex gap-3 text-sm">
            <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-400" />
            <div>
              <p className="flex flex-wrap items-center gap-2">
                {i === 0 ? t("Marked") : t("Changed")} {h.fromStatus && <><StatusPill status={h.fromStatus} /> →</>} <StatusPill status={h.toStatus} />
              </p>
              {(h.toRemark || h.fromRemark) && h.toRemark !== h.fromRemark && (
                <p className="mt-1 text-xs text-slate-600">{t("Remark:")}{" "}{h.fromRemark ? `“${h.fromRemark}” → ` : ""}{h.toRemark ? `“${h.toRemark}”` : t("(removed)")}</p>
              )}
              <p className="mt-0.5 text-xs text-slate-500">{h.changedBy} · {fmt.format(h.changedAt)}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
