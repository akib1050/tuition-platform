"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export interface MarkItem {
  questionId: string;
  number: number;
  type: string;
  prompt: string;
  marks: number;
  objective: boolean;
  options: { id: string; text: string; isCorrect: boolean }[];
  selected: string[];
  textAnswer: string | null;
  modelAnswer: string | null;
  autoMarks: number | null;
  awardedMarks: number | null;
  feedback: string | null;
}

export function MarkingForm({
  action, items, remarks, published, hasNext,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  items: MarkItem[];
  remarks: string;
  published: boolean;
  hasNext: boolean;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-4" noValidate>
      {published && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{t("This result is published. Saving a change records a correction and tells the student their result was updated.")}</p>
      )}
      <ol className="space-y-4">
        {items.map((it) => {
          const err = fe[`q:${it.questionId}`]?.[0];
          const needsMark = it.awardedMarks === null;
          return (
            <li key={it.questionId} className={`card ${needsMark ? "ring-2 ring-amber-300" : ""}`}>
              <input type="hidden" name="questionId" value={it.questionId} />
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium"><span className="text-slate-500">{it.number}.</span> <span className="whitespace-pre-line">{it.prompt}</span></p>
                <span className="shrink-0 text-xs text-slate-500">{t("out of")}{" "}{it.marks}</span>
              </div>
              {it.options.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {it.options.map((o, j) => {
                    const picked = it.selected.includes(o.id);
                    return (
                      <li key={o.id} className={`flex items-center gap-2 rounded-lg px-3 py-2 ${picked ? (o.isCorrect ? "bg-green-50 ring-1 ring-green-200" : "bg-red-50 ring-1 ring-red-200") : ""}`}>
                        <span aria-hidden className="w-5 text-slate-500">{it.type === "TRUE_FALSE" ? "" : `${String.fromCharCode(65 + j)}.`}</span>
                        <span>{o.text}</span>
                        {picked && <span className="text-xs font-medium">{t("← chosen")}</span>}
                        {o.isCorrect && <span className="ml-auto text-xs text-green-700">{t("✓ correct")}</span>}
                      </li>
                    );
                  })}
                  {it.selected.length === 0 && <li className="px-3 text-xs text-slate-500">{t("Not answered")}</li>}
                </ul>
              )}
              {!it.objective && (
                <div className="mt-3 space-y-2 text-sm">
                  <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3">{it.textAnswer ?? <span className="text-slate-400">{t("No answer")}</span>}</p>
                  {it.modelAnswer && <p className="text-xs text-slate-500"><span className="font-medium">{t("Model answer:")}</span> {it.modelAnswer}</p>}
                </div>
              )}
              <div className="mt-4 grid gap-3 sm:grid-cols-[10rem_1fr]">
                <div>
                  <label htmlFor={`m-${it.questionId}`} className="block text-xs font-medium text-slate-600">{t("Marks")}{" "}{it.autoMarks !== null && <span className="font-normal">{t("(auto:")}{" "}{it.autoMarks})</span>}
                  </label>
                  <div className="mt-1 flex items-center gap-1">
                    <input id={`m-${it.questionId}`} name={`marks:${it.questionId}`} type="number" min={0} max={it.marks} step={0.25}
                      defaultValue={it.awardedMarks ?? ""} placeholder="—" className="input w-24 py-1.5" aria-invalid={Boolean(err)} />
                    <span className="text-sm text-slate-500">/ {it.marks}</span>
                  </div>
                  {err && <p role="alert" className="mt-1 text-xs text-red-600">{err}</p>}
                </div>
                <div>
                  <label htmlFor={`f-${it.questionId}`} className="block text-xs font-medium text-slate-600">{t("Feedback for the student (optional)")}</label>
                  <input id={`f-${it.questionId}`} name={`feedback:${it.questionId}`} defaultValue={it.feedback ?? ""} maxLength={2000} className="input mt-1 py-1.5" />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <section className="card">
        <label htmlFor="remarks" className="block text-sm font-medium">{t("Overall remarks (optional)")}</label>
        <textarea id="remarks" name="remarks" rows={2} maxLength={2000} defaultValue={remarks} className="input mt-1.5" />
      </section>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur">
        <SubmitButton pendingText={t("Saving…")}>{t("Save marks")}</SubmitButton>
        {!published && (
          <button type="submit" name="intent" value="next" className="btn-secondary">{hasNext ? t("Save & mark next") : t("Save & finish")}</button>
        )}
        {state.success && <p role="status" className="text-sm text-green-700">✓ {t(state.success)}</p>}
        {state.formError && <p role="alert" className="text-sm text-red-700">{Object.keys(fe).some((k) => k.startsWith("q:")) ? t("Check the highlighted marks.") : (fe.marks?.[0] ?? state.formError)}</p>}
      </div>
    </form>
  );
}
