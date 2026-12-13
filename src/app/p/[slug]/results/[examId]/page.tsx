import { PageHeader } from "@/components/ui";
import { requireTenantRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/dates";
import { formatMarks } from "@/lib/exams/marking";
import { runOrNotFound } from "@/lib/forms/run-action";
import { getMyResult } from "@/server/services/results";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Result" };

export default async function MyResultPage(props: PageProps<"/p/[slug]/results/[examId]">) {
  const t = await getT();
  const { slug, examId } = await props.params;
  const ctx = await requireTenantRole(slug, "STUDENT");
  const r = await runOrNotFound(() => getMyResult(db, ctx, examId));
  const tz = ctx.tenant.timeZone;
  const { result } = r;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={r.exam.title} back={{ href: `/p/${slug}/results`, label: "My results" }}
        description={`${r.exam.className} · ${formatDateTime(r.exam.startsAt, tz, { dateStyle: "medium" })}`} />
      <section className="card mb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">{t("Your score")}</p>
            <p className="text-4xl font-semibold tabular-nums">{formatMarks(result.obtainedMarks)}<span className="text-xl font-normal text-slate-500"> / {formatMarks(result.totalMarks)}</span></p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-semibold tabular-nums">{result.percentage}%</p>
            {result.passed === true && <p className="text-sm font-medium text-green-700">{t("✓ Passed")}{r.exam.passMarks != null && ` (pass mark ${formatMarks(r.exam.passMarks)})`}</p>}
            {result.passed === false && <p className="text-sm font-medium text-red-700">{t("✗ Not passed")}{r.exam.passMarks != null && ` (pass mark ${formatMarks(r.exam.passMarks)})`}</p>}
          </div>
        </div>
        {result.remarks && (
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm"><p className="text-xs font-medium text-slate-500">{t("Teacher's remarks")}</p><p className="mt-1 whitespace-pre-line">{result.remarks}</p></div>
        )}
        <p className="mt-4 text-xs text-slate-500">{t("Published")}{" "}{result.publishedAt ? formatDateTime(result.publishedAt, tz) : ""}{result.version > 1 && " · this result was updated by your teacher"}
        </p>
      </section>

      <h2 className="mb-3 text-lg font-semibold">{t("Your answers")}</h2>
      <ol className="space-y-4">
        {r.items.map((q, i) => (
          <li key={q.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium"><span className="text-slate-500">{i + 1}.</span> <span className="whitespace-pre-line">{q.prompt}</span></p>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${q.awardedMarks >= q.marks ? "bg-green-50 text-green-800" : q.awardedMarks > 0 ? "bg-amber-50 text-amber-900" : "bg-slate-100 text-slate-700"}`}>
                {formatMarks(q.awardedMarks)} / {formatMarks(q.marks)}
              </span>
            </div>
            {q.options.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {q.options.map((o, j) => (
                  <li key={o.id} className={`flex items-center gap-2 rounded px-2 py-1 ${q.selected.includes(o.id) ? "bg-brand-50 font-medium" : "text-slate-600"}`}>
                    <span aria-hidden className="w-5 text-slate-500">{q.type === "TRUE_FALSE" ? "" : `${String.fromCharCode(65 + j)}.`}</span>
                    {o.text}{q.selected.includes(o.id) && <span className="text-xs font-normal text-brand-ink">{t("← your answer")}</span>}
                  </li>
                ))}
                {q.selected.length === 0 && <li className="px-2 text-xs text-slate-500">{t("Not answered")}</li>}
              </ul>
            )}
            {(q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER") && (
              <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm">{q.textAnswer ?? <span className="text-slate-400">{t("Not answered")}</span>}</p>
            )}
            {q.feedback && <p className="mt-3 border-l-2 border-brand-500 pl-3 text-sm text-slate-700"><span className="font-medium">{t("Feedback:")}</span> {q.feedback}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
