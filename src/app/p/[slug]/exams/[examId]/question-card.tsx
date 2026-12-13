"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import type { FormState } from "@/lib/forms/action-state";
import { QUESTION_TYPE_LABEL, type QuestionTypeValue } from "@/lib/validation/exams";
import { QuestionEditor, type EditableQuestion } from "./question-editor";
import { useT } from "@/lib/i18n/client";

export interface CardQuestion {
  id: string;
  number: number;
  type: QuestionTypeValue;
  prompt: string;
  marks: number;
  modelAnswer: string | null;
  options: { id: string; text: string; isCorrect: boolean }[];
}

export function QuestionCard({
  q, editable, isFirst, isLast, saveAction, deleteAction, moveAction,
}: {
  q: CardQuestion;
  editable: boolean;
  isFirst: boolean;
  isLast: boolean;
  saveAction: (prev: FormState, fd: FormData) => Promise<FormState>;
  deleteAction: () => Promise<void>;
  moveAction: (dir: "up" | "down") => Promise<void>;
}) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();

  const initial: EditableQuestion = {
    type: q.type, prompt: q.prompt, marks: q.marks, modelAnswer: q.modelAnswer,
    options: q.type === "TRUE_FALSE" || q.options.length === 0 ? [{ text: "", isCorrect: true }, { text: "", isCorrect: false }] : q.options.map(({ text, isCorrect }) => ({ text, isCorrect })),
    trueFalseAnswer: q.type === "TRUE_FALSE" ? (q.options.find((o) => o.isCorrect)?.text === "True" ? "true" : "false") : undefined,
  };

  return (
    <li className={`card ${pending ? "opacity-60" : ""}`}>
      {editing ? (
        <>
          <p className="mb-3 text-sm font-medium">{t("Edit question")}{" "}{q.number}</p>
          <QuestionEditor action={saveAction} initial={initial} onDone={() => setEditing(false)} submitLabel={t("Save question")} />
        </>
      ) : (
        <div className="flex gap-4">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-medium">{q.number}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="whitespace-pre-line font-medium">{q.prompt}</p>
              <span className="shrink-0 text-xs text-slate-500">{q.marks} {q.marks === 1 ? t("mark") : t("marks")} · {t(QUESTION_TYPE_LABEL[q.type])}</span>
            </div>
            {q.options.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {q.options.map((o, i) => (
                  <li key={o.id} className={`flex items-center gap-2 ${o.isCorrect ? "font-medium text-green-800" : "text-slate-700"}`}>
                    <span aria-hidden className="w-5 text-slate-500">{q.type === "TRUE_FALSE" ? "" : `${String.fromCharCode(65 + i)}.`}</span>
                    {o.text}
                    {o.isCorrect && <span className="text-xs">{t("✓ correct")}</span>}
                  </li>
                ))}
              </ul>
            )}
            {q.modelAnswer && <p className="mt-3 rounded-lg bg-slate-50 p-2 text-xs text-slate-600"><span className="font-medium">{t("Model answer:")}</span> {q.modelAnswer}</p>}
            {(q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER") && !q.modelAnswer && (
              <p className="mt-2 text-xs text-slate-500">{t("Written answer — marked by hand.")}</p>
            )}
            {editable && (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 text-sm">
                <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(true)}><Pencil />{t("Edit")}</button>
                <button type="button" disabled={isFirst || pending} className="btn-ghost btn-sm" onClick={() => start(() => moveAction("up"))} aria-label={`Move question ${q.number} up`}><ArrowUp />{t("Up")}</button>
                <button type="button" disabled={isLast || pending} className="btn-ghost btn-sm" onClick={() => start(() => moveAction("down"))} aria-label={`Move question ${q.number} down`}><ArrowDown />{t("Down")}</button>
                <span className="ml-auto flex items-center gap-1.5">
                  {confirming ? (
                    <>
                      <span className="text-slate-600">{t("Delete this question?")}</span>
                      <button type="button" className="btn-danger btn-sm" onClick={() => start(() => deleteAction())}><Trash2 />{t("Delete")}</button>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirming(false)}>{t("Keep")}</button>
                    </>
                  ) : (
                    <button type="button" className="btn-danger-ghost btn-sm" onClick={() => setConfirming(true)}><Trash2 />{t("Delete")}</button>
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
