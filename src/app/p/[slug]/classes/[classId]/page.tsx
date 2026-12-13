import Link from "next/link";
import { Badge, Notice, PageHeader, formatDate } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getClass, listEnrollableStudents } from "@/server/services/classes";
import { dropAction, enrollAction, setClassStatusAction } from "../actions";
import { EnrollForm } from "./enroll-form";
import { Archive, ArchiveRestore, BarChart3, ClipboardCheck, FilePlus2, Pencil, UserMinus, UserPlus } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Class" };

export default async function ClassPage(props: PageProps<"/p/[slug]/classes/[classId]">) {
  const t = await getT();
  const { slug, classId } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const [k, enrollable] = await Promise.all([
    runOrNotFound(() => getClass(db, ctx, classId)),
    listEnrollableStudents(db, ctx, classId),
  ]);
  const archived = k.status === "ARCHIVED";
  const statusAction = setClassStatusAction.bind(null, slug, k.id);

  return (
    <>
      <PageHeader
        title={k.name}
        back={{ href: `/p/${slug}/classes`, label: "Classes" }}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            {k.academicSession && <Badge>{k.academicSession}</Badge>}
            {archived && <Badge tone="amber">{t("Archived")}</Badge>}
            {k.subjects.map((s) => s.subject.name).join(", ") || "No subjects"}
          </span>
        }
        actions={
          <>
            {!archived && k.enrollments.length > 0 && (
              <Link href={`/p/${slug}/attendance/take?class=${k.id}`} className="btn-primary"><ClipboardCheck />{t("Take attendance")}</Link>
            )}
            <Link href={`/p/${slug}/attendance/report?class=${k.id}`} className="btn-secondary"><BarChart3 />{t("Attendance report")}</Link>
            {!archived && <Link href={`/p/${slug}/exams/new?class=${k.id}`} className="btn-secondary"><FilePlus2 />{t("New exam")}</Link>}
            <Link href={`/p/${slug}/classes/${k.id}/edit`} className="btn-secondary"><Pencil />{t("Edit")}</Link>
            <form action={statusAction}>
              <input type="hidden" name="status" value={archived ? "ACTIVE" : "ARCHIVED"} />
              <SubmitButton className={archived ? "btn-secondary" : "btn-danger"}>{archived ? <><ArchiveRestore />{t("Restore")}</> : <><Archive />{t("Archive")}</>}</SubmitButton>
            </form>
          </>
        }
      />
      <div className="mb-6 space-y-2">
        {sp.created && <Notice>{t("Class created. Now enrol your students.")}</Notice>}
        {sp.saved && <Notice>{t("Changes saved.")}</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="font-medium">{t("Students")}{" "}<span className="text-slate-500">({k.enrollments.length})</span></h2>
          </div>
          {k.enrollments.length === 0 ? (
            <p className="px-6 py-8 text-center text-sm text-slate-500">{t("No students enrolled yet.")}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {k.enrollments.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4 px-6 py-3 text-sm">
                  <div>
                    <Link href={`/p/${slug}/students/${e.student.id}`} className="font-medium hover:text-brand-ink">{e.student.fullName}</Link>
                    <p className="text-xs text-slate-500">{e.student.studentCode}{" "}{t("· since")}{" "}{formatDate(e.enrolledAt, ctx.tenant.timeZone)}</p>
                  </div>
                  <form action={dropAction.bind(null, slug, k.id, e.student.id)}>
                    <SubmitButton className="btn-danger-ghost btn-sm" pendingText={t("Removing…")}><UserMinus />{t("Remove")}</SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-6">
          {!archived && (
            <section className="card space-y-3">
              <h2 className="font-medium">{t("Enrol students")}</h2>
              <EnrollForm action={enrollAction.bind(null, slug, k.id)} students={enrollable} />
              <Link href={`/p/${slug}/students/new`} className="btn-ghost btn-sm"><UserPlus />{t("Add a new student")}</Link>
            </section>
          )}
          <section className="card space-y-2 text-sm">
            <h2 className="font-medium">{t("About")}</h2>
            <p><span className="text-slate-500">{t("Teacher:")}</span> {k.teachers.map((t) => t.teacher.displayName).join(", ") || "—"}</p>
            {k.schedule && <p><span className="text-slate-500">{t("Schedule:")}</span> {k.schedule}</p>}
            {(k.startDate || k.endDate) && (
              <p><span className="text-slate-500">{t("Runs:")}</span> {formatDate(k.startDate)} – {formatDate(k.endDate)}</p>
            )}
            {k.description && <p className="whitespace-pre-line text-slate-600">{k.description}</p>}
          </section>
        </aside>
      </div>
    </>
  );
}
