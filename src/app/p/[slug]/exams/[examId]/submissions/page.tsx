import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { AttemptBadge, ExamStateBadge } from "@/components/exam-ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { runOrNotFound } from "@/lib/forms/run-action";
import { listSubmissions } from "@/server/services/exams";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Submissions" };

export default async function SubmissionsPage(props: PageProps<"/p/[slug]/exams/[examId]/submissions">) {
  const t = await getT();
  const { slug, examId } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const { exam, rows, counts } = await runOrNotFound(() => listSubmissions(db, ctx, examId));
  const tz = ctx.tenant.timeZone;
  const total = exam._count.questions;
  return (
    <>
      <PageHeader title={`Submissions — ${exam.title}`} back={{ href: `/p/${slug}/exams/${exam.id}`, label: exam.title }}
        description={<span className="inline-flex items-center gap-2"><ExamStateBadge state={exam.state} /> {counts.submitted}{" "}{t("submitted ·")}{" "}{counts.inProgress}{" "}{t("in progress ·")}{" "}{counts.notStarted}{" "}{t("not started")}</span>} />
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">{t("Student")}</th><th className="px-4 py-3">{t("Status")}</th><th className="px-4 py-3">{t("Answered")}</th><th className="px-4 py-3">{t("Started")}</th><th className="px-4 py-3">{t("Submitted")}</th><th className="px-4 py-3"><span className="sr-only">{t("Review")}</span></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">{t("No students are enrolled in this class.")}</td></tr>}
            {rows.map((r) => (
              <tr key={r.student.id}>
                <td className="px-4 py-3"><p className="font-medium">{r.student.fullName}</p><p className="text-xs text-slate-500">{r.student.studentCode}</p></td>
                <td className="px-4 py-3"><AttemptBadge status={r.status === "NOT_STARTED" && exam.state === "ended" ? "MISSED" : r.status} /></td>
                <td className="px-4 py-3 tabular-nums">{r.submissionId ? `${r.answered} / ${total}` : "—"}</td>
                <td className="px-4 py-3 text-slate-600">{r.startedAt ? formatDateTime(r.startedAt, tz, { timeStyle: "short", dateStyle: "short" }) : "—"}</td>
                <td className="px-4 py-3 text-slate-600">{r.submittedAt ? formatDateTime(r.submittedAt, tz, { timeStyle: "short", dateStyle: "short" }) : "—"}</td>
                <td className="px-4 py-3 text-right">
                  {r.submissionId && r.status !== "IN_PROGRESS" && <Link href={`/p/${slug}/exams/${exam.id}/results/${r.submissionId}`} className="btn-secondary btn-sm">{t("Mark")}</Link>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm"><Link href={`/p/${slug}/exams/${exam.id}/results`} className="link">{t("Go to marking and results")}</Link></p>
    </>
  );
}
