import Link from "next/link";
import { Badge, Notice, PageHeader } from "@/components/ui";
import { ExamStateBadge } from "@/components/exam-ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatMarks } from "@/lib/exams/marking";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getMarkingOverview } from "@/server/services/results";
import { publishResultsAction } from "./actions";
import { PublishButton } from "./publish-button";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Marking & results" };

export default async function ResultsOverviewPage(props: PageProps<"/p/[slug]/exams/[examId]/results">) {
  const t = await getT();
  const { slug, examId } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const { exam, rows, counts, stats } = await runOrNotFound(() => getMarkingOverview(db, ctx, examId));
  const base = `/p/${slug}/exams/${exam.id}/results`;
  const ended = exam.state === "ended";

  return (
    <>
      <PageHeader title={`Marking — ${exam.title}`} back={{ href: `/p/${slug}/exams/${exam.id}`, label: exam.title }}
        description={<span className="inline-flex flex-wrap items-center gap-2"><ExamStateBadge state={exam.state} /> {exam.className}{" "}{t("· out of")}{" "}{formatMarks(exam.totalMarks)}{exam.passMarks != null && ` · pass ${formatMarks(exam.passMarks)}`}</span>} />
      {sp.saved && <div className="mb-4"><Notice>{t("Marks saved. All submissions are marked.")}</Notice></div>}

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <div className="card py-4"><p className="text-sm text-slate-500">{t("To mark")}</p><p className="mt-1 text-2xl font-semibold">{counts.toMark}</p></div>
        <div className="card py-4"><p className="text-sm text-slate-500">{t("Ready to publish")}</p><p className="mt-1 text-2xl font-semibold">{counts.ready}</p></div>
        <div className="card py-4"><p className="text-sm text-slate-500">{t("Published")}</p><p className="mt-1 text-2xl font-semibold">{counts.published}</p></div>
        <div className="card py-4"><p className="text-sm text-slate-500">{t("Average")}</p><p className="mt-1 text-2xl font-semibold">{stats ? `${stats.average}%` : "—"}</p>
          {stats && <p className="text-xs text-slate-500">{t("high")}{" "}{formatMarks(stats.highest)}{" "}{t("· low")}{" "}{formatMarks(stats.lowest)}{exam.passMarks != null && ` · ${stats.passed} passed`}</p>}</div>
      </div>

      <section className="card mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="text-sm">
          {!ended ? (
            <p className="text-slate-600">{t("You can mark submissions now. Results can be published once the exam has ended, so nobody still writing sees them.")}</p>
          ) : counts.toMark > 0 ? (
            <p className="text-amber-800">⚠ <strong>{counts.toMark}</strong>{" "}{t("submission")}{counts.toMark === 1 ? t(" still needs") : t("s still need")}{" "}{t("marking. Only fully marked results are published.")}</p>
          ) : counts.ready > 0 ? (
            <p className="text-slate-700">{t("Everything is marked. Publish to let students see their results.")}</p>
          ) : (
            <p className="text-slate-600">{t("All results are published.")}</p>
          )}
          {counts.inProgress > 0 && <p className="text-xs text-slate-500">{counts.inProgress}{" "}{t("student(s) still writing.")}</p>}
        </div>
        {ended && (counts.ready > 0 || counts.published > 0) && (
          <PublishButton
            action={publishResultsAction.bind(null, slug, exam.id, null)}
            disabled={counts.ready === 0}
            label={counts.ready > 0 ? t(counts.ready === 1 ? "Publish {n} result" : "Publish {n} results", { n: counts.ready }) : t("✓ All marked results published")}
          />
        )}
      </section>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">{t("Student")}</th><th className="px-4 py-3">{t("Marks")}</th><th className="px-4 py-3">%</th><th className="px-4 py-3">{t("Status")}</th><th className="px-4 py-3"><span className="sr-only">{t("Action")}</span></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.student.id}>
                <td className="px-4 py-3"><p className="font-medium">{r.student.fullName}</p><p className="text-xs text-slate-500">{r.student.studentCode}</p></td>
                <td className="px-4 py-3 tabular-nums">{r.result ? `${formatMarks(r.result.obtainedMarks)} / ${formatMarks(exam.totalMarks)}` : "—"}</td>
                <td className="px-4 py-3 tabular-nums">{r.result ? `${r.result.percentage}%` : "—"}{r.result?.passed === false && <span className="ml-2 text-xs text-red-700">{t("fail")}</span>}{r.result?.passed === true && <span className="ml-2 text-xs text-green-700">{t("pass")}</span>}</td>
                <td className="px-4 py-3">
                  {r.attempt === "NOT_STARTED" ? <Badge tone={ended ? "red" : "slate"}>{ended ? t("Absent") : t("Not started")}</Badge>
                    : r.attempt === "IN_PROGRESS" ? <Badge tone="amber">{t("Writing")}</Badge>
                    : !r.result ? <Badge>{t("Preparing")}</Badge>
                    : r.result.status === "PUBLISHED" ? <Badge tone="green">{t("✓ Published")}{r.result.version > 1 ? ` (v${r.result.version})` : ""}</Badge>
                    : r.result.pendingCount > 0 ? <Badge tone="amber">{r.result.pendingCount}{" "}{t("to mark")}</Badge>
                    : <Badge tone="blue">{t("Ready")}</Badge>}
                </td>
                <td className="px-4 py-3 text-right">
                  {r.submissionId && r.result && (
                    <Link href={`${base}/${r.submissionId}`} className={r.result.pendingCount > 0 ? "btn-primary btn-sm" : "btn-secondary btn-sm"}>
                      {r.result.pendingCount > 0 ? t("Mark") : r.result.status === "PUBLISHED" ? t("View / correct") : t("Review")}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
