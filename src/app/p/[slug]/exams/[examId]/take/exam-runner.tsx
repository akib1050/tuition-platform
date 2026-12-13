"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eraser, Send } from "lucide-react";
import type { AnswerInput } from "@/lib/validation/exams";
import type { SaveResult } from "./actions";
import { useT } from "@/lib/i18n/client";

export interface RunnerQuestion {
  id: string;
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER" | "LONG_ANSWER";
  prompt: string;
  marks: number;
  options: { id: string; text: string }[];
}

type AnswerState = Record<string, { selected: string[]; text: string }>;

const AUTOSAVE_MS = 10_000;

function fmt(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

export function ExamRunner({
  title, questions, initialAnswers, deadlineAt, serverNow, doneHref, autosave, submit,
}: {
  title: string;
  questions: RunnerQuestion[];
  initialAnswers: { questionId: string; selectedOptionIds: string[]; textAnswer: string | null }[];
  deadlineAt: string;
  serverNow: string;
  doneHref: string;
  autosave: (answers: AnswerInput[]) => Promise<SaveResult>;
  submit: (answers: AnswerInput[], timeUp?: boolean) => Promise<SaveResult & { late?: boolean }>;
}) {
  const t = useT();
  const router = useRouter();
  const [answers, setAnswers] = useState<AnswerState>(() =>
    Object.fromEntries(questions.map((q) => {
      const a = initialAnswers.find((x) => x.questionId === q.id);
      return [q.id, { selected: a?.selectedOptionIds ?? [], text: a?.textAnswer ?? "" }];
    })),
  );
  const dirty = useRef<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<{ kind: "idle" | "saving" | "saved" | "error"; at?: Date; msg?: string }>({ kind: "idle" });
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const finished = useRef(false);

  // Countdown corrected for the difference between this device's clock and the server's.
  const [skew] = useState(() => new Date(serverNow).getTime() - Date.now());
  const deadline = useMemo(() => new Date(deadlineAt).getTime(), [deadlineAt]);
  const [remaining, setRemaining] = useState(() => deadline - (Date.now() + skew));

  // The latest answers, readable synchronously by saves (state updates land a render later).
  const answersRef = useRef(answers);
  const payload = useCallback((ids?: Iterable<string>): AnswerInput[] =>
    [...(ids ?? questions.map((q) => q.id))].map((id) => {
      const q = questions.find((x) => x.id === id)!;
      const a = answersRef.current[id];
      const written = q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER";
      return { questionId: id, selectedOptionIds: written ? [] : a.selected, textAnswer: written ? a.text : undefined };
    }), [questions]);

  const finish = useCallback((late?: boolean) => {
    finished.current = true;
    router.replace(`${doneHref}?submitted=1${late ? "&late=1" : ""}`);
    router.refresh();
  }, [doneHref, router]);

  const saving = useRef(false);
  const again = useRef(false);
  const flush = useCallback(async (): Promise<void> => {
    if (saving.current) { again.current = true; return; } // one save at a time; re-run after
    saving.current = true;
    try {
      do {
        again.current = false;
        if (finished.current || dirty.current.size === 0) return;
        const ids = [...dirty.current];
        dirty.current.clear();
        setSaveState({ kind: "saving" });
        const r = await autosave(payload(ids)).catch(() => ({ ok: false as const, error: "You're offline. We'll keep trying." }));
        if (r.ok) setSaveState({ kind: "saved", at: new Date() });
        else {
          ids.forEach((id) => dirty.current.add(id));
          setSaveState({ kind: "error", msg: r.error });
          if ("finished" in r && r.finished) return finish(true);
          return; // retry on the next tick / when back online
        }
      } while (again.current);
    } finally {
      saving.current = false;
    }
  }, [autosave, payload, finish]);

  const doSubmit = useCallback(async (auto = false) => {
    if (finished.current) return;
    setSubmitting(true);
    const r = await submit(payload(), auto).catch(() => ({ ok: false as const, error: "Couldn't reach the server. Check your connection and try again." }));
    if (r.ok) return finish(r.late || auto);
    setSubmitting(false);
    setSaveState({ kind: "error", msg: r.error });
    if ("finished" in r && r.finished) finish(true);
  }, [submit, payload, finish]);

  useEffect(() => {
    const t = setInterval(() => {
      const left = deadline - (Date.now() + skew);
      setRemaining(left);
      if (left <= 0 && !finished.current) {
        clearInterval(t);
        void doSubmit(true);
      }
    }, 500);
    return () => clearInterval(t);
  }, [deadline, skew, doSubmit]);

  useEffect(() => {
    const t = setInterval(() => void flush(), AUTOSAVE_MS);
    const onHide = () => { if (document.visibilityState === "hidden") void flush(); };
    const onOnline = () => void flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("online", onOnline);
    const onUnload = (e: BeforeUnloadEvent) => { if (dirty.current.size && !finished.current) e.preventDefault(); };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [flush]);

  const update = (id: string, patch: Partial<{ selected: string[]; text: string }>, saveNow = false) => {
    const next = { ...answersRef.current, [id]: { ...answersRef.current[id], ...patch } };
    answersRef.current = next;
    setAnswers(next);
    dirty.current.add(id);
    if (saveNow) void flush();
  };

  const answeredCount = questions.filter((q) => answers[q.id].selected.length || answers[q.id].text.trim()).length;
  const lowTime = remaining < 5 * 60_000;

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <div className="sticky top-0 z-10 -mx-4 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-surface/95 px-4 py-3 backdrop-blur">
        <div className="min-w-0">
          <p className="truncate font-medium">{title}</p>
          <p className="text-xs text-slate-500" aria-live="polite">
            {t("{a} of {b} answered", { a: answeredCount, b: questions.length })}{" · "}
            {saveState.kind === "saving" ? t("Saving…") : saveState.kind === "saved" ? `${t("Saved")} ${saveState.at?.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : saveState.kind === "error" ? <span className="text-red-700">{t(saveState.msg)}</span> : t("Answers save automatically")}
          </p>
        </div>
        <div role="timer" aria-label={t("Time remaining")} className={`rounded-lg px-3 py-1.5 font-mono text-lg font-semibold tabular-nums ${lowTime ? "bg-red-50 text-red-700" : "bg-slate-100"}`}>
          {lowTime && <span aria-hidden>⏰ </span>}{fmt(remaining)}
        </div>
      </div>

      <ol className="space-y-5">
        {questions.map((q, i) => {
          const a = answers[q.id];
          const name = `q-${q.id}`;
          return (
            <li key={q.id} className="card">
              <fieldset>
                <legend className="flex w-full items-start justify-between gap-3">
                  <span className="font-medium"><span className="text-slate-500">{i + 1}.</span> <span className="whitespace-pre-line">{q.prompt}</span></span>
                  <span className="shrink-0 text-xs text-slate-500">{q.marks} {q.marks === 1 ? t("mark") : t("marks")}</span>
                </legend>
                {q.type === "MULTIPLE_CHOICE" && <p className="mt-1 text-xs text-slate-500">{t("Select all that apply.")}</p>}
                {(q.type === "SINGLE_CHOICE" || q.type === "TRUE_FALSE" || q.type === "MULTIPLE_CHOICE") && (
                  <div className={`mt-4 grid gap-2 ${q.type === "TRUE_FALSE" ? "grid-cols-2" : ""}`}>
                    {q.options.map((o, j) => {
                      const multi = q.type === "MULTIPLE_CHOICE";
                      const checked = a.selected.includes(o.id);
                      return (
                        <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition ${checked ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:bg-slate-50"}`}>
                          <input type={multi ? "checkbox" : "radio"} name={name} checked={checked} className="h-4 w-4"
                            onChange={(e) => update(q.id, { selected: multi ? (e.target.checked ? [...a.selected, o.id] : a.selected.filter((x) => x !== o.id)) : [o.id] }, true)} />
                          {q.type !== "TRUE_FALSE" && <span aria-hidden className="text-slate-500">{String.fromCharCode(65 + j)}.</span>}
                          <span>{o.text}</span>
                        </label>
                      );
                    })}
                    {!multi(q) && a.selected.length > 0 && (
                      <button type="button" className="btn-ghost btn-sm justify-self-start" onClick={() => update(q.id, { selected: [] }, true)}><Eraser />{t("Clear answer")}</button>
                    )}
                  </div>
                )}
                {q.type === "SHORT_ANSWER" && (
                  <input className="input mt-4" maxLength={500} value={a.text} aria-label={`Answer to question ${i + 1}`}
                    onChange={(e) => update(q.id, { text: e.target.value })} onBlur={() => void flush()} />
                )}
                {q.type === "LONG_ANSWER" && (
                  <textarea className="input mt-4" rows={7} maxLength={10000} value={a.text} aria-label={`Answer to question ${i + 1}`}
                    onChange={(e) => update(q.id, { text: e.target.value })} onBlur={() => void flush()} />
                )}
              </fieldset>
            </li>
          );
        })}
      </ol>

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {confirming ? (
            <>
              <p className="text-sm">
                {answeredCount < questions.length
                  ? <><strong>{questions.length - answeredCount}{" "}{t("unanswered.")}</strong>{" "}{t("Submit anyway? You can't change answers after this.")}</>
                  : t("Submit your answers? You can't change them after this.")}
              </p>
              <div className="flex gap-2">
                <button type="button" className="btn-secondary" onClick={() => setConfirming(false)} disabled={submitting}>{t("Keep working")}</button>
                <button type="button" className="btn-primary" onClick={() => void doSubmit()} disabled={submitting}><Send />{submitting ? t("Submitting…") : t("Yes, submit")}</button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-600">{t("{a} of {b} answered", { a: answeredCount, b: questions.length })}</p>
              <button type="button" className="btn-primary" onClick={() => { void flush(); setConfirming(true); }}><Send />{t("Submit exam")}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const multi = (q: RunnerQuestion) => q.type === "MULTIPLE_CHOICE";
