import Link from "next/link";
import { Badge, Notice, PageHeader, STUDENT_STATUS_TONE, formatDate } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getStudent } from "@/server/services/students";
import { getStudentAttendance } from "@/server/services/attendance";
import { RateText, StatusPill, CountsLine } from "@/components/attendance-ui";
import { MonthlyRateChart } from "@/components/charts/attendance-charts";
import { listStudentResults } from "@/server/services/results";
import { formatMarks } from "@/lib/exams/marking";
import { Badge as ResultBadge } from "@/components/ui";
import { formatIsoDate, addDays, todayIn } from "@/lib/dates";
import { inviteStudentAction, revokeInviteAction, setStudentStatusAction } from "../actions";
import { InvitePanel } from "./invite-panel";
import { Archive, CircleSlash, Pencil, RotateCcw, X } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Student" };

export default async function StudentPage(props: PageProps<"/p/[slug]/students/[studentId]">) {
  const t = await getT();
  const { slug, studentId } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const s = await runOrNotFound(() => getStudent(db, ctx, studentId));
  const today = todayIn(ctx.tenant.timeZone);
  const [att, results] = await Promise.all([
    getStudentAttendance(db, ctx, s.id, { from: addDays(today, -89), to: today }),
    listStudentResults(db, ctx, s.id),
  ]);
  const now = new Date();
  const pending = s.invitations.find((i) => !i.acceptedAt && !i.revokedAt && i.expiresAt > now);
  const activeEnrollments = s.enrollments.filter((e) => e.status === "ACTIVE");
  const pastEnrollments = s.enrollments.filter((e) => e.status !== "ACTIVE");
  const statusAction = setStudentStatusAction.bind(null, slug, s.id);
  const tz = ctx.tenant.timeZone;

  const details: [string, React.ReactNode][] = [
    ["Student ID", s.studentCode],
    ["Email", s.email ?? "—"],
    ["Phone", s.phone ?? "—"],
    ["Date of birth", formatDate(s.dateOfBirth)],
    ["Joined", formatDate(s.joinedOn)],
    ["Address", s.address ?? "—"],
    ["Guardian", [s.guardianName, s.guardianPhone].filter(Boolean).join(" · ") || "—"],
  ];

  return (
    <>
      <PageHeader
        title={s.fullName}
        back={{ href: `/p/${slug}/students`, label: "Students" }}
        description={<span className="inline-flex gap-2"><Badge tone={STUDENT_STATUS_TONE[s.status]}>{t(s.status.toLowerCase())}</Badge>{s.studentCode}</span>}
        actions={<Link href={`/p/${slug}/students/${s.id}/edit`} className="btn-secondary"><Pencil />{t("Edit details")}</Link>}
      />
      <div className="mb-6 space-y-2">
        {sp.created && <Notice>{t("Student added. Next: enrol them in a class and invite them to the portal.")}</Notice>}
        {sp.saved && <Notice>{t("Changes saved.")}</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card">
            <h2 className="font-medium">{t("Details")}</h2>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {details.map(([k, v]) => (
                <div key={k}><dt className="text-slate-500">{k}</dt><dd className="mt-0.5">{v}</dd></div>
              ))}
            </dl>
            {s.notes && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">
                <p className="text-xs font-medium text-slate-500">{t("Private notes")}</p>
                <p className="mt-1 whitespace-pre-line">{s.notes}</p>
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="font-medium">{t("Classes")}</h2>
            {activeEnrollments.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">{t("Not enrolled in any class. Open a class to enrol students.")}</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {activeEnrollments.map((e) => (
                  <li key={e.id} className="flex justify-between py-2">
                    <Link href={`/p/${slug}/classes/${e.class.id}`} className="link">
                      {e.class.name}{e.class.academicSession && ` · ${e.class.academicSession}`}
                    </Link>
                    <span className="text-slate-500">{t("since")}{" "}{formatDate(e.enrolledAt, tz)}</span>
                  </li>
                ))}
              </ul>
            )}
            {pastEnrollments.length > 0 && (
              <p className="mt-3 text-xs text-slate-500">{t("Previously in:")}{" "}{pastEnrollments.map((e) => e.class.name).join(", ")}</p>
            )}
          </section>

          <section className="card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-medium">{t("Attendance")}{" "}<span className="text-sm font-normal text-slate-500">{t("· last 90 days")}</span></h2>
              <p className="text-sm"><RateText summary={att.summary} /> <span className="text-xs">(<CountsLine summary={att.summary} />)</span></p>
            </div>
            {att.records.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">{t("No attendance recorded yet.")}</p>
            ) : (
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                {att.monthly.length > 0 && <MonthlyRateChart data={att.monthly} />}
                <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto text-sm">
                  {att.records.slice(0, 30).map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 py-1.5">
                      <span>{formatIsoDate(r.date, { day: "numeric", month: "short" })} <span className="text-xs text-slate-500">· {r.className}</span></span>
                      <StatusPill status={r.status} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card">
            <h2 className="font-medium">{t("Exam results")}</h2>
            {results.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">{t("No exam results yet.")}</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {results.map((r) => (
                  <li key={r.submission.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/p/${slug}/exams/${r.submission.exam.id}/results/${r.submission.id}`} className="hover:text-brand-ink">{r.submission.exam.title}</Link>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{formatMarks(r.obtainedMarks)} / {formatMarks(r.totalMarks)} · {r.percentage}%</span>
                      {r.status === "PUBLISHED" ? <ResultBadge tone="green">{t("Published")}</ResultBadge> : r.pendingCount ? <ResultBadge tone="amber">{t("To mark")}</ResultBadge> : <ResultBadge tone="blue">{t("Not published")}</ResultBadge>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card space-y-3">
            <h2 className="font-medium">{t("Portal access")}</h2>
            {s.userId ? (
              <p className="text-sm">
                {s.status === "ACTIVE" ? <Badge tone="green">{t("Account active")}</Badge> : <Badge tone="amber">{t("Access disabled")}</Badge>}
                <span className="mt-2 block text-slate-600">{t("Signs in as")}{" "}{s.user?.email}</span>
              </p>
            ) : s.status !== "ACTIVE" ? (
              <p className="text-sm text-slate-600">{t("Reactivate this student to invite them.")}</p>
            ) : (
              <>
                {pending && (
                  <div className="rounded-lg bg-brand-50 p-3 text-sm">
                    <p>{t("Invited")}{" "}<strong>{pending.email}</strong>{" "}{t("on")}{" "}{formatDate(pending.createdAt, tz)}.</p>
                    <p className="text-xs text-slate-600">{t("Expires")}{" "}{formatDate(pending.expiresAt, tz)}</p>
                    <form action={revokeInviteAction.bind(null, slug, s.id, pending.id)} className="mt-2">
                      <SubmitButton className="btn-danger-ghost btn-sm" pendingText={t("Cancelling…")}><X />{t("Cancel invitation")}</SubmitButton>
                    </form>
                  </div>
                )}
                <InvitePanel action={inviteStudentAction.bind(null, slug, s.id)} defaultEmail={s.email ?? ""} hasPending={Boolean(pending)} />
              </>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="font-medium">{t("Status")}</h2>
            <p className="text-sm text-slate-600">{t("Inactive or archived students can't sign in and can't be enrolled. Nothing is deleted.")}</p>
            <div className="flex flex-wrap gap-2">
              {s.status !== "ACTIVE" && (
                <form action={statusAction}><input type="hidden" name="status" value="ACTIVE" /><SubmitButton className="btn-secondary btn-sm"><RotateCcw />{t("Reactivate")}</SubmitButton></form>
              )}
              {s.status === "ACTIVE" && (
                <form action={statusAction}><input type="hidden" name="status" value="INACTIVE" /><SubmitButton className="btn-secondary btn-sm"><CircleSlash />{t("Mark inactive")}</SubmitButton></form>
              )}
              {s.status !== "ARCHIVED" && (
                <form action={statusAction}><input type="hidden" name="status" value="ARCHIVED" /><SubmitButton className="btn-danger btn-sm"><Archive />{t("Archive")}</SubmitButton></form>
              )}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
