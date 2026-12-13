import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge, Notice, PageHeader } from "@/components/ui";
import { AttemptBadge } from "@/components/exam-ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { formatMarks } from "@/lib/exams/marking";
import { runOrNotFound } from "@/lib/forms/run-action";
import { AppError } from "@/server/errors";
import { getMarkingSheet } from "@/server/services/results";
import { publishResultsAction, saveMarksAction } from "../actions";
import { PublishButton } from "../publish-button";
import { MarkingForm } from "./marking-form";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Mark submission" };

export default async function MarkSubmissionPage(props: PageProps<"/p/[slug]/exams/[examId]/results/[submissionId]">) {
  const t = await getT();
  const { slug, examId, submissionId } = await props.params;
  const sp = await props.searchParams;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const base = `/p/${slug}/exams/${examId}/results`;
  let sheet;
  try {
    sheet = await runOrNotFound(() => getMarkingSheet(db, ctx, submissionId));
  } catch (err) {
    if (err instanceof AppError && err.code === "CONFLICT") redirect(base);
    throw err;
  }
  if (sheet.exam.id !== examId) notFound();
  const { result, submission } = sheet;
  const published = result.status === "PUBLISHED";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={submission.student.fullName} back={{ href: base, label: "All submissions" }}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <AttemptBadge status={submission.status as "SUBMITTED"} />
            {published ? <Badge tone="green">{t("Published")}{result.version > 1 ? ` · v${result.version}` : ""}</Badge> : result.pendingCount ? <Badge tone="amber">{result.pendingCount}{" "}{t("to mark")}</Badge> : <Badge tone="blue">{t("Marked")}</Badge>}
            {sheet.exam.title}{" "}{t("· submitted")}{" "}{submission.submittedAt ? formatDateTime(submission.submittedAt, ctx.tenant.timeZone) : "—"}
          </span>
        }
        actions={
          <>
            {sheet.prevId && <Link href={`${base}/${sheet.prevId}`} className="btn-secondary px-3" aria-label={t("Previous student")}>←</Link>}
            {sheet.nextId && <Link href={`${base}/${sheet.nextId}`} className="btn-secondary px-3" aria-label={t("Next student")}>→</Link>}
          </>
        } />
      {sp.saved && <div className="mb-4"><Notice>{t("Saved. Here's the next submission to mark.")}</Notice></div>}
      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg font-semibold tabular-nums">{formatMarks(result.obtainedMarks)} / {formatMarks(result.totalMarks)} <span className="text-base font-normal text-slate-500">· {result.percentage}%</span>
          {result.passed === true && <span className="ml-2 text-sm text-green-700">{t("Pass")}</span>}{result.passed === false && <span className="ml-2 text-sm text-red-700">{t("Fail")}</span>}
          {result.pendingCount > 0 && <span className="ml-2 text-sm text-amber-800">{t("so far ·")}{" "}{result.pendingCount}{" "}{t("still to mark")}</span>}
        </p>
        {result.pendingCount === 0 && sheet.exam.state === "ended" && (
          <PublishButton action={publishResultsAction.bind(null, slug, examId, [submission.id])} disabled={published}
            label={published ? t("✓ Published") : t("Publish this result")} className="btn-secondary" />
        )}
      </div>
      <MarkingForm
        action={saveMarksAction.bind(null, slug, examId, submission.id, sheet.nextUnmarked)}
        published={published}
        hasNext={Boolean(sheet.nextUnmarked)}
        remarks={result.remarks ?? ""}
        items={sheet.items.map((it, i) => ({
          questionId: it.question.id, number: i + 1, type: it.question.type, prompt: it.question.prompt, marks: it.question.marks,
          objective: it.objective, options: it.question.options.map(({ id, text, isCorrect }) => ({ id, text, isCorrect })),
          selected: it.selected, textAnswer: it.textAnswer, modelAnswer: it.question.modelAnswer,
          autoMarks: it.autoMarks, awardedMarks: it.awardedMarks, feedback: it.feedback,
        }))}
      />
    </div>
  );
}
