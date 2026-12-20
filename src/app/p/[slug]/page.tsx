import Link from "next/link";
import { Badge, EmptyState, Notice } from "@/components/ui";
import { requireTenant } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getTenantOverview } from "@/server/services/tenants";
import { getMyStudentProfile } from "@/server/services/students";
import type { TenantContext } from "@/server/services/tenant-access";
import { getAttendanceOverview, getMyAttendance } from "@/server/services/attendance";
import { RateText } from "@/components/attendance-ui";
import { formatRate } from "@/lib/attendance/rules";
import { listExams } from "@/server/services/exams";
import { listMyExams } from "@/server/services/exam-taking";
import { getMarkingQueue, listMyResults } from "@/server/services/results";
import { formatMarks } from "@/lib/exams/marking";
import { BarChart3, CalendarClock, ClipboardCheck, Layers, Plus, UserPlus, Users, type LucideIcon } from "lucide-react";
import { SetupChecklist, STEP_ICONS, type SetupStep } from "./setup-checklist";
import { formatDateTime } from "@/lib/dates";
import { getLocale, getT } from "@/lib/i18n/server";
import { intlLocale } from "@/lib/i18n/config";

export const metadata = { title: "Dashboard" };

const ACTION_LABEL: Record<string, string> = {
  "tenant.created": "Portal created",
  "tenant.settings_updated": "Settings updated",
  "tenant.exported": "Portal data exported",
  "tenant.student_fields_updated": "Student permissions changed",
  "tenant.suspended": "Portal suspended by platform",
  "tenant.reactivated": "Portal reactivated by platform",
  "student.created": "Student added",
  "student.updated": "Student details updated",
  "student.self_updated": "A student updated their profile",
  "student.status_active": "Student reactivated",
  "student.status_inactive": "Student marked inactive",
  "student.status_archived": "Student archived",
  "class.created": "Class created",
  "class.updated": "Class updated",
  "class.archived": "Class archived",
  "class.restored": "Class restored",
  "subject.created": "Subject added",
  "subject.updated": "Subject renamed",
  "subject.archived": "Subject archived",
  "subject.restored": "Subject restored",
  "enrollment.added": "Students enrolled",
  "enrollment.dropped": "Student removed from a class",
  "invitation.created": "Student invited",
  "invitation.revoked": "Invitation cancelled",
  "invitation.accepted": "A student joined the portal",
  "join_request.created": "A student asked to join",
  "join_request.approved": "Join request approved",
  "join_request.rejected": "Join request rejected",
  "join_request.cancelled": "A student cancelled their join request",
  "tenant.join_requests_enabled": "Student sign-up turned on",
  "tenant.join_requests_disabled": "Student sign-up turned off",
  "teacher.invited": "Teacher invited",
  "teacher.joined": "A teacher joined the portal",
  "teacher.disabled": "Teacher access turned off",
  "teacher.reactivated": "Teacher access turned back on",
  "class.teachers_updated": "Class teachers changed",
  "tenant.plan_changed": "Plan changed by TuitionHub",
  "teacher.profile_updated": "Teacher profile updated",
  "attendance.recorded": "Attendance taken",
  "exam.created": "Exam created",
  "exam.updated": "Exam updated",
  "exam.rescheduled": "Exam rescheduled",
  "exam.published": "Exam published",
  "exam.unpublished": "Exam moved back to draft",
  "exam.closed": "Exam ended early",
  "exam.cancelled": "Exam cancelled",
  "exam.deleted": "Draft exam deleted",
  "exam.attempt_started": "A student started an exam",
  "exam.submitted": "A student submitted an exam",
  "results.published": "Exam results published",
  "result.corrected": "A published result was corrected",
  "attendance.updated": "Attendance corrected",
  "attendance.cancelled": "Class marked as not held",
  "attendance.uncancelled": "Class un-cancelled",
};

export default async function TenantDashboard(props: PageProps<"/p/[slug]">) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenant(slug);
  if (ctx.membership.role === "STUDENT") return <StudentDashboard ctx={ctx} joined={Boolean(sp.joined)} />;
  return <StaffDashboard ctx={ctx} welcome={Boolean(sp.welcome)} />;
}

async function StaffDashboard({ ctx, welcome }: { ctx: TenantContext; welcome: boolean }) {
  const t = await getT();
  const [o, att, exams, queue, me] = await Promise.all([
    getTenantOverview(db, ctx), getAttendanceOverview(db, ctx), listExams(db, ctx), getMarkingQueue(db, ctx),
    db.teacherProfile.findFirst({ where: { tenantId: ctx.tenant.id, userId: ctx.userId }, select: { displayName: true } }),
  ]);
  const upcomingExams = exams.filter((e) => e.state === "scheduled" || e.state === "open");
  const pendingToday = att.classesToday.filter((c) => c.state === "pending");
  const base = `/p/${ctx.tenant.slug}`;
  const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.tenant.timeZone });
  const hasEnrolledClass = o.classes.some((c) => c.studentCount > 0);
  const I = STEP_ICONS;
  const steps: SetupStep[] = [
    { id: "brand", done: Boolean(ctx.tenant.brandColor || ctx.tenant.logoUrl), label: "Add your logo and brand colour", hint: "Students see it on the sign-in page and every screen.", action: "Open settings", href: `${base}/settings`, minutes: 1, icon: I.Palette },
    { id: "subjects", done: o.subjectCount > 0, label: "Add the subjects you teach", hint: "Physics, ICT, English… used to tag classes and exams.", action: "Add subjects", href: `${base}/subjects`, minutes: 1, icon: I.BookMarked },
    { id: "class", done: o.classCount > 0, label: "Create a class or batch", hint: "A batch groups the students who study together, like “HSC 2027 Batch A”.", action: "Create a class", href: `${base}/classes/new`, minutes: 2, icon: I.Users },
    { id: "students", done: o.students > 0, label: "Add your students", hint: "Name, student ID and a guardian's phone number.", action: "Add a student", href: `${base}/students/new`, minutes: 3, icon: I.UserPlus },
    { id: "invite", done: o.studentsWithAccount > 0 || o.pendingInvites > 0, label: "Invite students to the portal", hint: "Each student gets a link to sign in and see their classes and results.", action: "Invite students", href: `${base}/students`, needs: ["students"], minutes: 2, icon: I.Send },
    { id: "attendance", done: att.overall.total > 0, label: "Take attendance", hint: "Tap present, late or absent for each student in a class.", action: "Take attendance", href: `${base}/attendance/take`, needs: hasEnrolledClass ? [] : ["class", "students"], minutes: 2, icon: I.ClipboardCheck },
    { id: "exam", done: exams.some((e) => e.status !== "DRAFT"), label: "Schedule your first exam", hint: "A timed online test; multiple-choice questions mark themselves.", action: "Create an exam", href: `${base}/exams/new`, needs: ["class"], minutes: 5, icon: I.FilePlus2 },
  ];
  const allDone = steps.every((s) => s.done);
  const nextStep = steps.find((s) => !s.done);

  // Greeting in the portal's own time zone.
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: ctx.tenant.timeZone }).format(now));
  const greeting = t(hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");
  const firstName = me?.displayName.split(" ")[0];
  const today = new Intl.DateTimeFormat(intlLocale(await getLocale()), { weekday: "long", day: "numeric", month: "long", timeZone: ctx.tenant.timeZone }).format(now);
  const toMark = queue.reduce((n, e) => n + e.toMark, 0);
  const focus =
    pendingToday.length > 0 ? (pendingToday.length === 1 ? t("Attendance is still open for {name} today.", { name: pendingToday[0].name }) : t("Attendance is still open for {n} classes today.", { n: pendingToday.length }))
    : toMark > 0 ? t(toMark === 1 ? "{n} written answer is waiting for your marks." : "{n} written answers are waiting for your marks.", { n: toMark })
    : upcomingExams.some((e) => e.state === "open") ? t("An exam is open right now.")
    : !allDone && nextStep ? t("{done} of {total} setup steps done. Next: {step}.", { done: steps.filter((s) => s.done).length, total: steps.length, step: t(nextStep.label) })
    : t("You're all caught up.");

  return (
    <div className="space-y-6">
      {welcome && <Notice>{t("Your portal is ready at")}{" "}<strong>/p/{ctx.tenant.slug}</strong>{t(". Share that address with your students.")}</Notice>}

      <section className="relative isolate overflow-hidden rounded-2xl bg-brand-600 px-6 py-7 text-white shadow-[0_18px_40px_-24px_var(--color-brand-600)] sm:px-8">
        <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.12]" style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0 27px, white 27px 28px)" }} />
        <div aria-hidden className="absolute inset-y-0 left-4 -z-10 w-px bg-white/25 sm:left-5" />
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="text-sm text-white/75">{today}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{greeting}{firstName ? `, ${firstName}` : ""}</h1>
            <p className="mt-2 max-w-[52ch] text-white/85">{focus}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`${base}/students/new`} className="btn border border-white/35 text-white hover:bg-white/10"><UserPlus />{t("Add student")}</Link>
            <Link href={`${base}/classes/new`} className="btn bg-white text-brand-600 shadow-sm hover:bg-white/90"><Plus />{t("New class")}</Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat icon={Users} label={t("Active students")} value={o.students} href={`${base}/students`}
          sub={o.students === 0 ? t("Add your first student") : o.pendingInvites ? t(o.pendingInvites === 1 ? "{n} invite waiting" : "{n} invites waiting", { n: o.pendingInvites }) : t("{n} signed in to the portal", { n: o.studentsWithAccount })} />
        <Stat icon={CalendarClock} label={t("Upcoming exams")} value={upcomingExams.length} href={`${base}/exams`}
          sub={upcomingExams.find((e) => e.state === "open") ? t("One is open now") : upcomingExams[0] ? `${t("Next:")} ${formatDateTime(upcomingExams[upcomingExams.length - 1].startsAt, ctx.tenant.timeZone, { dateStyle: "medium" })}` : t("Nothing scheduled")} />
        <Stat icon={Layers} label={t("Classes")} value={o.classCount} href={`${base}/classes`}
          sub={o.classCount === 0 ? t("Create a class or batch") : t("{n} meeting today", { n: att.classesToday.length })} />
        <Stat icon={BarChart3} label={t("Attendance, last 30 days")} value={formatRate(att.overall.rate)} href={`${base}/attendance`}
          sub={att.overall.total === 0 ? t("No attendance taken yet") : att.lowStudents.length ? t("{n} below 75%", { n: att.lowStudents.length }) : t("Everyone above 75%")} warn={att.lowStudents.length > 0} />
      </div>

      {queue.length > 0 && (
        <section className="card">
          <h2 className="font-medium">{t("Marking & results")}</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {queue.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <span>{e.title}</span>
                <span className="flex items-center gap-3">
                  {e.toMark > 0 ? <Badge tone="amber">{e.toMark}{" "}{t("to mark")}</Badge> : e.state === "ended" ? <Badge tone="blue">{t("Ready to publish")}</Badge> : <Badge>{t("Exam still open")}</Badge>}
                  <Link href={`${base}/exams/${e.id}/results`} className="btn-secondary btn-sm">{e.toMark > 0 ? t("Mark") : t("Open")}</Link>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pendingToday.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm">
          <span className="flex items-center gap-2"><ClipboardCheck size={18} aria-hidden className="shrink-0 text-brand-ink" />{t("Attendance not taken today for:")}{" "}<strong>{pendingToday.map((c) => c.name).join(", ")}</strong></span>
          <Link href={`${base}/attendance/take?class=${pendingToday[0].id}&date=${att.today}`} className="btn-primary btn-sm">{t("Take attendance")}</Link>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">{t("Classes")}</h2>
            <Link href={`${base}/classes`} className="link text-sm">{t("View all classes")}</Link>
          </div>
          {o.classes.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-slate-200 px-6 py-10 text-center">
              <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-ink"><Layers size={22} /></span>
              <p className="mt-3 font-medium">{t("No classes yet")}</p>
              <p className="mt-1 max-w-[40ch] text-sm text-slate-600">{t("Create a batch, add its subjects and schedule, then enrol students into it.")}</p>
              <Link href={`${base}/classes/new`} className="btn-primary btn-sm mt-4"><Plus />{t("Create your first class")}</Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {o.classes.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2 text-sm">
                  <Link href={`${base}/classes/${c.id}`} className="hover:text-brand-ink">
                    {c.name} {c.academicSession && <span className="text-slate-500">· {c.academicSession}</span>}
                  </Link>
                  <span className="tabular-nums text-slate-600">{c.studentCount}{" "}{t("students")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {allDone ? (
          <section className="card">
            <h2 className="font-medium">{t("Low attendance · 30 days")}</h2>
            {att.lowStudents.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">{t("Nobody below 75%. 👍")}</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {att.lowStudents.slice(0, 6).map((s) => (
                  <li key={s.studentId} className="flex justify-between py-2">
                    <Link href={`${base}/students/${s.studentId}`} className="hover:text-brand-ink">{s.fullName}</Link>
                    <RateText summary={s.summary} />
                  </li>
                ))}
              </ul>
            )}
            <h2 className="mt-6 font-medium">{t("Recently added students")}</h2>
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {o.recentStudents.map((s) => (
                <li key={s.id} className="flex justify-between py-2">
                  <Link href={`${base}/students/${s.id}`} className="hover:text-brand-ink">{s.fullName}</Link>
                  <span className="text-slate-500">{s.studentCode}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <div className="order-first lg:order-none"><SetupChecklist steps={steps} /></div>
        )}
      </div>

      <section className="card">
        <h2 className="font-medium">{t("Recent activity")}</h2>
        {o.recentActivity.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">{t("Changes you and your students make will show up here.")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {o.recentActivity.map((a) => (
              <li key={a.id} className="flex justify-between gap-4 py-2 text-sm">
                <span>{t(ACTION_LABEL[a.action] ?? a.action)}</span>
                <span className="shrink-0 text-slate-500">{fmt.format(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

async function StudentDashboard({ ctx, joined }: { ctx: TenantContext; joined: boolean }) {
  const t = await getT();
  const [{ profile }, att, exams, results] = await Promise.all([
    getMyStudentProfile(db, ctx), getMyAttendance(db, ctx), listMyExams(db, ctx), listMyResults(db, ctx),
  ]);
  const openExams = exams.filter((e) => e.state === "open" && (e.mine === "NOT_STARTED" || e.mine === "IN_PROGRESS"));
  const upcoming = exams.filter((e) => e.state === "scheduled");
  const examBase = `/p/${ctx.tenant.slug}/exams`;
  const firstName = profile.fullName.split(" ")[0];
  return (
    <div className="space-y-6">
      {joined && <Notice>{t("Welcome! Your student account at")}{" "}{ctx.tenant.name}{" "}{t("is active.")}</Notice>}
      {openExams.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm">
          <span>● <strong>{e.title}</strong>{" "}{t("is open now — closes")}{" "}{formatDateTime(e.endsAt, ctx.tenant.timeZone, { timeStyle: "short" })}.</span>
          <Link href={`${examBase}/${e.id}`} className="btn-primary btn-sm">{e.mine === "IN_PROGRESS" ? t("Continue exam") : t("Start exam")}</Link>
        </div>
      ))}
      <div>
        <h1 className="text-2xl font-semibold">{t("Hello,")}{" "}{firstName}</h1>
        <p className="text-sm text-slate-600">{t("Student ID")}{" "}{profile.studentCode}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={t("My classes")} value={profile.enrollments.length} />
        <Stat label={t("Attendance · 30 days")} value={formatRate(att.summary.rate)} href={`/p/${ctx.tenant.slug}/attendance`}
          sub={att.summary.considered ? `${t("{a} of {b} classes", { a: att.summary.attended, b: att.summary.considered })}${att.low ? ` · ⚠ ${t("below 75%")}` : ""}` : t("No classes recorded yet")} />
        <Stat label={t("Upcoming exams")} value={upcoming.length} href={examBase}
          sub={upcoming[0] ? `Next: ${upcoming[0].title}, ${formatDateTime(upcoming[0].startsAt, ctx.tenant.timeZone)}` : undefined} />
      </div>
      {results.length > 0 && (
        <section className="card">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">{t("Recent results")}</h2>
            <Link href={`/p/${ctx.tenant.slug}/results`} className="link text-sm">{t("All results")}</Link>
          </div>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {results.slice(0, 3).map((r) => (
              <li key={r.submission.exam.id}>
                <Link href={`/p/${ctx.tenant.slug}/results/${r.submission.exam.id}`} className="flex justify-between py-2 hover:text-brand-ink">
                  <span>{r.submission.exam.title}</span>
                  <span className="tabular-nums">{formatMarks(r.obtainedMarks)} / {formatMarks(r.totalMarks)} · {r.percentage}%</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="mb-3 font-medium">{t("My classes")}</h2>
        {profile.enrollments.length === 0 ? (
          <EmptyState title={t("You're not in any class yet")} body={t("Your teacher will add you to your classes.")} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {profile.enrollments.map(({ class: c }) => (
              <div key={c.id} className="card">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium">{c.name}</h3>
                  {c.academicSession && <Badge>{c.academicSession}</Badge>}
                </div>
                <p className="mt-1 text-sm text-slate-600">{c.subjects.map((s) => s.subject.name).join(", ") || "—"}</p>
                {c.schedule && <p className="mt-2 text-xs text-slate-500">🕒 {c.schedule}</p>}
                <p className="mt-2 text-xs text-slate-500">{t("Teacher:")}{" "}{c.teachers.map((t) => t.teacher.displayName).join(", ") || "—"}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, sub, href, icon: Icon, warn }: { label: string; value: number | string; sub?: string; href?: string; icon?: LucideIcon; warn?: boolean }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-slate-500">{label}</p>
        {Icon && (
          <span aria-hidden className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 min-[400px]:flex text-brand-ink transition group-hover:bg-brand-600 group-hover:text-white">
            <Icon size={18} />
          </span>
        )}
      </div>
      <p className="mt-1 font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      {sub && <p className={`mt-1 text-xs ${warn ? "font-medium text-amber-700" : "text-slate-500"}`}>{sub}</p>}
    </>
  );
  return href
    ? <Link href={href} className="card group block p-4 transition hover:-translate-y-0.5 sm:p-6 hover:border-brand-200 hover:shadow-md">{body}</Link>
    : <div className="card">{body}</div>;
}
