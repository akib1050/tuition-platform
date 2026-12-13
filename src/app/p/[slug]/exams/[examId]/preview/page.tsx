import { PageHeader } from "@/components/ui";
import { marksLabel } from "@/components/exam-ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/dates";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getExam } from "@/server/services/exams";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Preview exam" };

/** What students will see — rendered from the same data shape, without answer keys. */
export default async function PreviewExamPage(props: PageProps<"/p/[slug]/exams/[examId]/preview">) {
  const t = await getT();
  const { slug, examId } = await props.params;
  const ctx = await requireTenantRole(slug, "OWNER", "TEACHER");
  const exam = await runOrNotFound(() => getExam(db, ctx, examId));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Preview: ${exam.title}`} back={{ href: `/p/${slug}/exams/${exam.id}`, label: "Back to exam" }}
        description={`${exam.questions.length} questions · ${marksLabel(exam.totalMarks)} · ${formatDuration(exam.durationMinutes)}. This is read-only and correct answers are hidden, just as students see it.`} />
      {exam.instructions && <div className="card mb-5 whitespace-pre-line text-sm">{exam.instructions}</div>}
      <ol className="space-y-5">
        {exam.questions.map((q, i) => (
          <li key={q.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium"><span className="text-slate-500">{i + 1}.</span> <span className="whitespace-pre-line">{q.prompt}</span></p>
              <span className="shrink-0 text-xs text-slate-500">{marksLabel(q.marks)}</span>
            </div>
            {q.type === "MULTIPLE_CHOICE" && <p className="mt-1 text-xs text-slate-500">{t("Select all that apply.")}</p>}
            {q.options.length > 0 && (
              <div className={`mt-4 grid gap-2 ${q.type === "TRUE_FALSE" ? "grid-cols-2" : ""}`}>
                {q.options.map((o, j) => (
                  <div key={o.id} className="flex items-center gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm">
                    <span aria-hidden className={`h-4 w-4 border border-slate-400 ${q.type === "MULTIPLE_CHOICE" ? "rounded" : "rounded-full"}`} />
                    {q.type !== "TRUE_FALSE" && <span className="text-slate-500">{String.fromCharCode(65 + j)}.</span>}
                    {o.text}
                  </div>
                ))}
              </div>
            )}
            {q.type === "SHORT_ANSWER" && <div className="input mt-4 h-10 bg-slate-50" aria-hidden />}
            {q.type === "LONG_ANSWER" && <div className="input mt-4 h-32 bg-slate-50" aria-hidden />}
          </li>
        ))}
      </ol>
    </div>
  );
}
