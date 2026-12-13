import Link from "next/link";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { CountsLine, RateText, RULES_NOTE, StatusPill, SummaryStats } from "@/components/attendance-ui";
import { MonthlyRateChart } from "@/components/charts/attendance-charts";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatIsoDate, isValidIsoDate, todayIn } from "@/lib/dates";
import { AppError } from "@/server/errors";
import { defaultRange, getAttendanceOverview, getMyAttendance, listSessions } from "@/server/services/attendance";
import { listClasses } from "@/server/services/classes";
import type { TenantContext } from "@/server/services/tenant-access";
import { RangeFilter } from "./range-filter";
import { BarChart3, ChevronLeft, ChevronRight, ClipboardCheck } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Attendance" };

type SP = Record<string, string | string[] | undefined>;
const str = (sp: SP, k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

function rangeFrom(sp: SP, ctx: TenantContext) {
  const d = defaultRange(ctx);
  const from = isValidIsoDate(str(sp, "from")) ? str(sp, "from") : d.from;
  const to = isValidIsoDate(str(sp, "to")) ? str(sp, "to") : d.to;
  return from <= to ? { from, to } : d;
}

export default async function AttendancePage(props: PageProps<"/p/[slug]/attendance">) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenant(slug);
  return ctx.membership.role === "STUDENT" ? <MyAttendance ctx={ctx} sp={sp} /> : <StaffAttendance ctx={ctx} sp={sp} />;
}

async function StaffAttendance({ ctx, sp }: { ctx: TenantContext; sp: SP }) {
  const t = await getT();
  const base = `/p/${ctx.tenant.slug}/attendance`;
  const range = rangeFrom(sp, ctx);
  const classId = str(sp, "class");
  const page = Number(str(sp, "page")) || 1;
  const [overview, classes, sessions] = await Promise.all([
    getAttendanceOverview(db, ctx),
    listClasses(db, ctx, { status: "ALL" }),
    listSessions(db, ctx, { ...range, classId: classId || undefined, page }).catch((e) => {
      if (e instanceof AppError && e.code === "VALIDATION") return null;
      throw e;
    }),
  ]);
  const today = overview.today;
  const qs = (p: number) => `${base}?${new URLSearchParams({ ...range, ...(classId && { class: classId }), page: String(p) })}`;

  return (
    <>
      <PageHeader title={t("Attendance")} description={`${t("Today is")} ${formatIsoDate(today, { dateStyle: "full" })} (${ctx.tenant.timeZone}).`}
        actions={<Link href={`${base}/take`} className="btn-primary"><ClipboardCheck />{t("Take attendance")}</Link>} />

      <div className="mb-8 grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="font-medium">{t("Today's classes")}</h2>
          {overview.classesToday.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">{t("No active classes with students yet.")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {overview.classesToday.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>{c.name} {c.academicSession && <span className="text-slate-500">· {c.academicSession}</span>}</span>
                  <span className="flex items-center gap-3">
                    {c.state === "marked" && <Badge tone="green">{t("✓ Marked")}</Badge>}
                    {c.state === "cancelled" && <Badge tone="amber">{t("Not held")}</Badge>}
                    {c.state === "pending" && <Badge>{t("Not marked")}</Badge>}
                    <Link href={`${base}/take?class=${c.id}&date=${today}`} className={c.state === "pending" ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>
                      {c.state === "pending" ? t("Take") : t("Open")}
                    </Link>
                    <Link href={`${base}/report?class=${c.id}`} className="btn-ghost btn-sm" aria-label={`Attendance report for ${c.name}`}><BarChart3 />{t("Report")}</Link>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="font-medium">{t("Last 30 days")}</h2>
          <p className="mt-2 text-3xl font-semibold"><RateText summary={overview.overall} /></p>
          <p className="text-xs text-slate-500">{t("overall attendance ·")}{" "}<CountsLine summary={overview.overall} /></p>
          <h3 className="mt-5 text-sm font-medium">{t("Low attendance")}</h3>
          {overview.lowStudents.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500">{t("Nobody below 75%. 👍")}</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm">
              {overview.lowStudents.slice(0, 6).map((s) => (
                <li key={s.studentId} className="flex justify-between">
                  <Link href={`/p/${ctx.tenant.slug}/students/${s.studentId}`} className="hover:text-brand-ink">{s.fullName}</Link>
                  <RateText summary={s.summary} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <h2 className="mb-3 text-lg font-semibold">{t("Attendance history")}</h2>
      <RangeFilter action={base} from={range.from} to={range.to} today={today} hidden={classId ? { class: classId } : {}}
        extra={
          <div>
            <label htmlFor="class-filter" className="block text-xs font-medium text-slate-600">{t("Class")}</label>
            <select id="class-filter" name="class" defaultValue={classId} className="input mt-1 w-auto">
              <option value="">{t("All classes")}</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.academicSession && ` (${c.academicSession})`}</option>)}
            </select>
          </div>
        } />
      {!sessions || sessions.items.length === 0 ? (
        <EmptyState title={t("No attendance recorded in this period")} body={t("Open a class and take attendance to see it here.")} />
      ) : (
        <>
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-3">{t("Date")}</th><th className="px-4 py-3">{t("Class")}</th><th className="px-4 py-3">{t("Topic")}</th><th className="px-4 py-3">{t("Present · Late · Absent · Excused")}</th><th className="px-4 py-3">{t("Rate")}</th><th className="px-4 py-3"><span className="sr-only">{t("Open")}</span></th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3">{formatIsoDate(s.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="px-4 py-3">{s.class.name}</td>
                    <td className="px-4 py-3 text-slate-600">{s.cancelled ? <Badge tone="amber">{t("Not held")}</Badge> : s.topic ?? "—"}</td>
                    <td className="px-4 py-3">{s.cancelled ? "—" : <CountsLine summary={s.summary} />}</td>
                    <td className="px-4 py-3">{s.cancelled ? "—" : <RateText summary={s.summary} />}</td>
                    <td className="px-4 py-3 text-right"><Link href={`${base}/take?class=${s.class.id}&date=${s.date}`} className="btn-ghost btn-sm">{t("Open")}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sessions.pageCount > 1 && (
            <nav aria-label={t("Pagination")} className="mt-4 flex items-center justify-between text-sm">
              <span className="text-slate-500">{t("Page {page} of {count}", { page: sessions.page, count: sessions.pageCount })}</span>
              <div className="flex gap-2">
                {sessions.page > 1 && <Link href={qs(sessions.page - 1)} className="btn-secondary btn-sm"><ChevronLeft />{t("Previous")}</Link>}
                {sessions.page < sessions.pageCount && <Link href={qs(sessions.page + 1)} className="btn-secondary btn-sm">{t("Next")}<ChevronRight /></Link>}
              </div>
            </nav>
          )}
        </>
      )}
      <p className="mt-6 text-xs text-slate-500">{RULES_NOTE}</p>
    </>
  );
}

async function MyAttendance({ ctx, sp }: { ctx: TenantContext; sp: SP }) {
  const t = await getT();
  const base = `/p/${ctx.tenant.slug}/attendance`;
  const range = rangeFrom(sp, ctx);
  const data = await getMyAttendance(db, ctx, range);
  const today = todayIn(ctx.tenant.timeZone);
  return (
    <>
      <PageHeader title={t("My attendance")} />
      <RangeFilter action={base} from={range.from} to={range.to} today={today} />
      <SummaryStats summary={data.summary} />
      {data.records.length === 0 ? (
        <div className="mt-6"><EmptyState title={t("No attendance recorded in this period")} /></div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-1">
            {data.monthly.length > 0 && (
              <section className="card">
                <h2 className="mb-3 font-medium">{t("By month")}</h2>
                <MonthlyRateChart data={data.monthly} />
              </section>
            )}
            <section className="card">
              <h2 className="font-medium">{t("By class")}</h2>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {data.byClass.map((c) => (
                  <li key={c.classId} className="flex justify-between py-2"><span>{c.name}</span><RateText summary={c.summary} /></li>
                ))}
              </ul>
            </section>
          </div>
          <section className="card p-0 lg:col-span-2">
            <h2 className="border-b border-slate-200 px-6 py-4 font-medium">{t("Every class")}</h2>
            <ul className="divide-y divide-slate-100">
              {data.records.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-sm">
                  <div>
                    <p className="font-medium">{formatIsoDate(r.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</p>
                    <p className="text-xs text-slate-500">{r.className}{r.topic && ` · ${r.topic}`}{r.remark && ` · “${r.remark}”`}</p>
                  </div>
                  <StatusPill status={r.status} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <p className="mt-6 text-xs text-slate-500">{RULES_NOTE}</p>
    </>
  );
}
