"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import type { FormState } from "@/lib/forms/action-state";
import { QUESTION_TYPE_LABEL, QUESTION_TYPES, type QuestionTypeValue } from "@/lib/validation/exams";
import { useT } from "@/lib/i18n/client";

export interface EditableQuestion {
  type: QuestionTypeValue;
  prompt: string;
  marks: number;
  options: { text: string; isCorrect: boolean }[];
  trueFalseAnswer?: "true" | "false";
  modelAnswer?: string | null;
}

const blank: EditableQuestion = {
  type: "SINGLE_CHOICE", prompt: "", marks: 1,
  options: [{ text: "", isCorrect: true }, { text: "", isCorrect: false }, { text: "", isCorrect: false }, { text: "", isCorrect: false }],
};

export function QuestionEditor({
  action, initial, onDone, submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: EditableQuestion;
  onDone?: () => void;
  submitLabel: string;
}) {
  const t = useT();
  const [q, setQ] = useState<EditableQuestion>(initial ?? blank);
  const [round, setRound] = useState(0);
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();

  // Submitted with onSubmit rather than <form action>: React resets a form after a successful
  // action, which would wipe these controlled fields' DOM values behind React's back.
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitted = q;
    const fd = new FormData();
    fd.set("payload", JSON.stringify(submitted));
    startTransition(async () => {
      const result = await action(state, fd);
      setState(result);
      if (!result.success) return;
      if (onDone) return onDone();
      // Clear for the next question, keeping type and marks. If the teacher already started
      // typing the next one while this was saving, leave their text alone.
      setQ((cur) => (cur.prompt === submitted.prompt ? { ...blank, type: cur.type, marks: cur.marks } : cur));
      setRound((r) => r + 1);
    });
  }

  const choice = q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE";
  const written = q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER";
  const errors = state.fieldErrors ?? {};
  const setOption = (i: number, patch: Partial<{ text: string; isCorrect: boolean }>) =>
    setQ((prev) => ({
      ...prev,
      options: prev.options.map((o, j) => {
        if (j === i) return { ...o, ...patch };
        // single choice: marking one correct unmarks the others
        if (patch.isCorrect && prev.type === "SINGLE_CHOICE") return { ...o, isCorrect: false };
        return o;
      }),
    }));

  const id = (s: string) => `${s}-${round}-${initial ? "edit" : "new"}`;

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <div>
          <label htmlFor={id("type")} className="block text-sm font-medium">{t("Question type")}</label>
          <select id={id("type")} className="input mt-1.5" value={q.type}
            onChange={(e) => {
              const type = e.target.value as QuestionTypeValue;
              setQ((prev) => ({
                ...prev, type,
                options: type === "SINGLE_CHOICE"
                  ? prev.options.map((o, i) => ({ ...o, isCorrect: i === Math.max(0, prev.options.findIndex((x) => x.isCorrect)) }))
                  : prev.options,
              }));
            }}>
            {QUESTION_TYPES.map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABEL[t]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={id("marks")} className="block text-sm font-medium">{t("Marks")}</label>
          <input id={id("marks")} type="number" min={0.25} step={0.25} className="input mt-1.5" value={q.marks}
            onChange={(e) => setQ((p) => ({ ...p, marks: Number(e.target.value) }))} aria-invalid={Boolean(errors.marks)} />
        </div>
      </div>
      {errors.marks && <p role="alert" className="text-xs text-red-600">{t(errors.marks[0])}</p>}

      <div>
        <label htmlFor={id("prompt")} className="block text-sm font-medium">{q.type === "TRUE_FALSE" ? t("Statement") : t("Question")}</label>
        <textarea id={id("prompt")} rows={3} className="input mt-1.5" maxLength={5000} value={q.prompt}
          onChange={(e) => setQ((p) => ({ ...p, prompt: e.target.value }))} aria-invalid={Boolean(errors.prompt)}
          placeholder={q.type === "TRUE_FALSE" ? t("e.g. Sound travels faster than light.") : t("Type the question")} />
        {errors.prompt && <p role="alert" className="mt-1 text-xs text-red-600">{t(errors.prompt[0])}</p>}
      </div>

      {choice && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t("Options")}{" "}<span className="font-normal text-slate-500">{t("— mark")}{" "}{q.type === "SINGLE_CHOICE" ? t("the correct one") : t("every correct one")}</span>
          </legend>
          {q.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-600" title={t("Correct answer")}>
                <input type={q.type === "SINGLE_CHOICE" ? "radio" : "checkbox"} name={id("correct")} checked={o.isCorrect}
                  onChange={(e) => setOption(i, { isCorrect: q.type === "SINGLE_CHOICE" ? true : e.target.checked })}
                  className="h-4 w-4" aria-label={`Option ${i + 1} is correct`} />
              </label>
              <span aria-hidden className="w-5 text-sm text-slate-500">{String.fromCharCode(65 + i)}.</span>
              <input value={o.text} maxLength={500} onChange={(e) => setOption(i, { text: e.target.value })}
                className="input py-1.5" aria-label={`Option ${String.fromCharCode(65 + i)}`} placeholder={`Option ${String.fromCharCode(65 + i)}`} />
              {q.options.length > 2 && (
                <button type="button" className="btn-ghost btn-sm btn-icon text-slate-500 hover:text-red-700" aria-label={`Remove option ${String.fromCharCode(65 + i)}`}
                  onClick={() => setQ((p) => {
                    const options = p.options.filter((_, j) => j !== i);
                    if (p.type === "SINGLE_CHOICE" && !options.some((x) => x.isCorrect)) options[0] = { ...options[0], isCorrect: true };
                    return { ...p, options };
                  })}><X /></button>
              )}
            </div>
          ))}
          {q.options.length < 10 && (
            <button type="button" className="btn-secondary btn-sm"
              onClick={() => setQ((p) => ({ ...p, options: [...p.options, { text: "", isCorrect: false }] }))}><Plus />{t("Add option")}</button>
          )}
          {errors.options && <p role="alert" className="text-xs text-red-600">{t(errors.options[0])}</p>}
        </fieldset>
      )}

      {q.type === "TRUE_FALSE" && (
        <fieldset>
          <legend className="text-sm font-medium">{t("Correct answer")}</legend>
          <div className="mt-2 flex gap-4">
            {(["true", "false"] as const).map((v) => (
              <label key={v} className="flex items-center gap-2 text-sm">
                <input type="radio" name={id("tf")} checked={q.trueFalseAnswer === v} onChange={() => setQ((p) => ({ ...p, trueFalseAnswer: v }))} className="h-4 w-4" />
                {v === "true" ? t("True") : t("False")}
              </label>
            ))}
          </div>
          {errors.trueFalseAnswer && <p role="alert" className="mt-1 text-xs text-red-600">{t(errors.trueFalseAnswer[0])}</p>}
        </fieldset>
      )}

      {written && (
        <div>
          <label htmlFor={id("model")} className="block text-sm font-medium">{t("Model answer / marking guide")}{" "}<span className="font-normal text-slate-500">{t("(optional, never shown to students)")}</span></label>
          <textarea id={id("model")} rows={2} className="input mt-1.5" maxLength={5000} value={q.modelAnswer ?? ""}
            onChange={(e) => setQ((p) => ({ ...p, modelAnswer: e.target.value }))} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary" disabled={pending} aria-disabled={pending}>
          {pending ? t("Saving…") : <>{!onDone && <Plus />}{submitLabel}</>}
        </button>
        {onDone && <button type="button" className="btn-ghost" onClick={onDone}>{t("Cancel")}</button>}
        {state.formError && !state.fieldErrors && <p role="alert" className="text-sm text-red-700">{t(state.formError)}</p>}
        {state.success && !onDone && <p role="status" className="text-sm text-green-700">✓ {t(state.success)}</p>}
      </div>
    </form>
  );
}
