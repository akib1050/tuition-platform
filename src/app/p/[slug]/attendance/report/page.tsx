import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/ui";
import { CountsLine, RateBar, RateText, RULES_NOTE, SummaryStats } from "@/components/attendance-ui";
import { RateTrendChart, StatusLegend, StatusStackChart } from "@/components/charts/attendance-charts";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatIsoDate, isValidIsoDate, todayIn } from "@/lib/dates";
import { runOrNotFound } from "@/lib/forms/run-action";
import { defaultRange, getClassReport } from "@/server/services/attendance";
import { listClasses } from "@/server/services/classes";
import { RangeFilter } from "../range-filter";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Attendance report" };

export default async function ReportPage(props: PageProps<"/p/[slug]/attendance/report">) {
  const t = await getT();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const base = `/p/${slug}/attendance`;
  const classes = await listClasses(db, ctx, { status: "ALL" });
  const classId = typeof sp.class === "string" ? sp.class : classes[0]?.id;
  if (!classId) {
    return (<><PageHeader title={t("Attendance report")} back={{ href: base, label: "Attendance" }} /><EmptyState title={t("No classes yet")} /></>);
  }
  const d = defaultRange(ctx);
  const from = typeof sp.from === "string" && isValidIsoDate(sp.from) ? sp.from : d.from;
  const to = typeof sp.to === "string" && isValidIsoDate(sp.to) ? sp.to : d.to;
  if (from > to) redirect(`${base}/report?class=${classId}`);
  const report = await runOrNotFound(() => getClassReport(db, ctx, classId, { from, to }));
  const today = todayIn(ctx.tenant.timeZone);
  const low = report.students.filter((s) => s.low);

  return (
    <>
      <PageHeader title={`Attendance — ${report.class.name}`} back={{ href: base, label: "Attendance" }}
        description={`${formatIsoDate(from)} – ${formatIsoDate(to)} · ${report.heldSessions} classes held${report.cancelledSessions ? ` · ${report.cancelledSessions} not held` : ""}`}
        actions={<Link href={`${base}/take?class=${classId}&date=${today}`} className="btn-primary">{t("Take today's attendance")}</Link>} />
      <RangeFilter action={`${base}/report`} from={from} to={to} today={today} hidden={{ class: classId }}
        extra={
          <div>
            <label htmlFor="report-class" className="block text-xs font-medium text-slate-600">{t("Class")}</label>
            <select id="report-class" name="class" defaultValue={classId} className="input mt-1 w-auto">
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.academicSession && ` (${c.academicSession})`}</option>)}
            </select>
          </div>
        } />

      {report.heldSessions === 0 ? (
        <EmptyState title={t("No attendance recorded in this period")} body={t("Take attendance for this class to see trends here.")} />
      ) : (
        <div className="space-y-6">
          <SummaryStats summary={report.overall} label={t("Class attendance")} />
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card">
              <h2 className="font-medium">{t("Attendance rate by class day")}</h2>
              <p className="mb-3 text-xs text-slate-500">{t("Hover a point for the breakdown.")}</p>
              <RateTrendChart data={report.series} />
            </section>
            <section className="card">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-medium">{t("Students by status")}</h2>
                <StatusLegend />
              </div>
              <StatusStackChart data={report.series} />
            </section>
          </div>

          {low.length > 0 && (
            <p role="status" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              ⚠ {low.length} {low.length === 1 ? t("student is") : t("students are")}{" "}{t("below 75%:")}{" "}{low.map((s) => s.fullName).join(", ")}.
            </p>
          )}

          <section className="card overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <caption className="border-b border-slate-200 px-6 py-4 text-left font-medium">{t("Students")}</caption>
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-3">{t("Student")}</th><th className="px-4 py-3">{t("Present · Late · Absent · Excused")}</th><th className="px-4 py-3">{t("Attended")}</th><th className="px-4 py-3">{t("Rate")}</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.students.map((s) => (
                  <tr key={s.studentId} className={s.low ? "bg-red-50/40" : ""}>
                    <td className="px-4 py-3">
                      <Link href={`/p/${slug}/students/${s.studentId}`} className="font-medium hover:text-brand-ink">{s.fullName}</Link>
                      <p className="text-xs text-slate-500">{s.studentCode}</p>
                    </td>
                    <td className="px-4 py-3"><CountsLine summary={s.summary} /></td>
                    <td className="px-4 py-3 tabular-nums">{s.summary.attended} / {s.summary.considered}</td>
                    <td className="px-4 py-3"><span className="flex items-center gap-3"><RateBar rate={s.summary.rate} /><RateText summary={s.summary} /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
      <p className="mt-6 text-xs text-slate-500">{RULES_NOTE}</p>
    </>
  );
}
