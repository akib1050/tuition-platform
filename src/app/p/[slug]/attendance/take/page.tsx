import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { addDays, formatIsoDate, isValidIsoDate, todayIn } from "@/lib/dates";
import { runOrNotFound } from "@/lib/forms/run-action";
import { AppError } from "@/server/errors";
import { getAttendanceSheet } from "@/server/services/attendance";
import { listClasses } from "@/server/services/classes";
import { setCancelledAction, saveAttendanceAction } from "../actions";
import { AttendanceSheet } from "./attendance-sheet";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Take attendance" };

export default async function TakeAttendancePage(props: PageProps<"/p/[slug]/attendance/take">) {
  const t = await getT();
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const today = todayIn(ctx.tenant.timeZone);
  const classId = typeof sp.class === "string" ? sp.class : "";
  const date = typeof sp.date === "string" && isValidIsoDate(sp.date) ? sp.date : today;
  const base = `/p/${slug}/attendance`;

  const classes = await listClasses(db, ctx);
  if (!classId) {
    if (classes.length === 1) redirect(`${base}/take?class=${classes[0].id}&date=${date}`);
    return (
      <>
        <PageHeader title={t("Take attendance")} back={{ href: base, label: "Attendance" }} />
        <ClassDatePicker classes={classes} classId="" date={date} today={today} base={base} />
      </>
    );
  }

  let sheet;
  try {
    sheet = await runOrNotFound(() => getAttendanceSheet(db, ctx, classId, date));
  } catch (err) {
    if (err instanceof AppError && err.code === "VALIDATION") redirect(`${base}/take?class=${classId}&date=${today}`);
    throw err;
  }
  const cancelAction = setCancelledAction.bind(null, slug, classId, date);
  const fmtTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.tenant.timeZone });
  const prev = addDays(date, -1);
  const next = addDays(date, 1);

  return (
    <>
      <PageHeader
        title={sheet.class.name}
        back={{ href: base, label: "Attendance" }}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-800">{formatIsoDate(date, { dateStyle: "full" })}</span>
            {date === today && <Badge tone="blue">{t("Today")}</Badge>}
            {sheet.session?.cancelled && <Badge tone="amber">{t("Class cancelled")}</Badge>}
          </span>
        }
        actions={
          <>
            <Link href={`${base}/take?class=${classId}&date=${prev}`} className="btn-secondary px-3" aria-label={t("Previous day")}>←</Link>
            {date < today && <Link href={`${base}/take?class=${classId}&date=${next}`} className="btn-secondary px-3" aria-label={t("Next day")}>→</Link>}
            <Link href={`${base}/report?class=${classId}`} className="btn-secondary">{t("Report")}</Link>
          </>
        }
      />
      <ClassDatePicker classes={classes} classId={classId} date={date} today={today} base={base} />

      {sheet.lastEdit && (
        <p className="mb-4 text-xs text-slate-500">{t("Last saved by")}{" "}{sheet.lastEdit.by} · {fmtTime.format(sheet.lastEdit.at)}</p>
      )}

      {sheet.session?.cancelled ? (
        <div className="space-y-4">
          <Notice tone="amber">{t("This class was marked as not held on this day")}{sheet.session.note ? ` — ${sheet.session.note}` : ""}{t(". It doesn't count towards attendance.")}</Notice>
          <form action={cancelAction}>
            <input type="hidden" name="cancelled" value="false" />
            <SubmitButton className="btn-secondary">{t("Undo — the class was held")}</SubmitButton>
          </form>
        </div>
      ) : (
        <>
          <AttendanceSheet
            key={`${classId}-${date}`}
            action={saveAttendanceAction.bind(null, slug, classId, date)}
            rows={sheet.rows}
            topic={sheet.session?.topic ?? ""}
            note={sheet.session?.note ?? ""}
            historyBase={`${base}/records`}
          />
          <details className="mt-6 text-sm">
            <summary className="cursor-pointer text-slate-600 hover:text-slate-900">{t("Class didn't happen (holiday, cancelled)?")}</summary>
            <form action={cancelAction} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="cancelled" value="true" />
              <label htmlFor="cancel-note" className="sr-only">{t("Reason")}</label>
              <input id="cancel-note" name="note" maxLength={200} placeholder={t("Reason (optional), e.g. Victory Day")} className="input max-w-xs" />
              <SubmitButton className="btn-secondary">{t("Mark as not held")}</SubmitButton>
            </form>
          </details>
        </>
      )}
    </>
  );
}

async function ClassDatePicker({ classes, classId, date, today, base }: {
  classes: { id: string; name: string; academicSession: string }[]; classId: string; date: string; today: string; base: string;
}) {
  const t = await getT();
  if (classes.length === 0) {
    return <p className="card text-sm text-slate-600">{t("Create a class and enrol students first.")}</p>;
  }
  return (
    <form action={`${base}/take`} className="mb-6 flex flex-wrap items-end gap-2">
      <div>
        <label htmlFor="class" className="block text-xs font-medium text-slate-600">{t("Class")}</label>
        <select id="class" name="class" defaultValue={classId} required className="input mt-1 w-auto">
          {!classId && <option value="">{t("Choose a class…")}</option>}
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.academicSession && ` (${c.academicSession})`}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="date" className="block text-xs font-medium text-slate-600">{t("Date")}</label>
        <input id="date" name="date" type="date" defaultValue={date} max={today} required className="input mt-1 w-auto" />
      </div>
      <button className="btn-secondary">{t("Open")}</button>
    </form>
  );
}
