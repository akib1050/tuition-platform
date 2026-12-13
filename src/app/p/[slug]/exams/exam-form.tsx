"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function ExamForm({
  action, classes, subjects, initial = {}, timeZone, submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  classes: { id: string; name: string; academicSession: string }[];
  subjects: { id: string; name: string }[];
  initial?: Record<string, string>;
  timeZone: string;
  submitLabel: string;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const v = { ...initial, ...(state.values ?? {}) };
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="max-w-2xl space-y-6" noValidate>
      {state.formError && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{t(state.formError)}</p>}
      <section className="card space-y-5">
        <Field label={t("Exam title")} name="title" errors={fe.title}>
          <input id="title" name="title" className="input" maxLength={150} defaultValue={v.title ?? ""} placeholder={t("e.g. Physics — Chapter 3 test")} aria-invalid={Boolean(fe.title)} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Class")} name="classId" errors={fe.classId}>
            <select id="classId" name="classId" className="input" defaultValue={v.classId ?? ""} aria-invalid={Boolean(fe.classId)}>
              <option value="">{t("Choose a class…")}</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.academicSession && ` (${c.academicSession})`}</option>)}
            </select>
          </Field>
          <Field label={t("Subject (optional)")} name="subjectId" errors={fe.subjectId}>
            <select id="subjectId" name="subjectId" className="input" defaultValue={v.subjectId ?? ""}>
              <option value="">—</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t("Instructions for students (optional)")} name="instructions" errors={fe.instructions}>
          <textarea id="instructions" name="instructions" rows={4} className="input" maxLength={5000} defaultValue={v.instructions ?? ""}
            placeholder={t("e.g. Answer all questions. Calculators are allowed.")} />
        </Field>
      </section>
      <section className="card space-y-5">
        <div>
          <h2 className="font-medium">{t("Schedule")}</h2>
          <p className="text-xs text-slate-500">{t("Times are in your portal's time zone (")}{timeZone}).</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Opens at")} name="startsAt" errors={fe.startsAt} hint={t("Students can start from this time.")}>
            <input id="startsAt" name="startsAt" type="datetime-local" className="input" defaultValue={v.startsAt ?? ""} aria-invalid={Boolean(fe.startsAt)} />
          </Field>
          <Field label={t("Closes at")} name="endsAt" errors={fe.endsAt} hint={t("No one can start or submit after this.")}>
            <input id="endsAt" name="endsAt" type="datetime-local" className="input" defaultValue={v.endsAt ?? ""} aria-invalid={Boolean(fe.endsAt)} />
          </Field>
          <Field label={t("Time allowed (minutes)")} name="durationMinutes" errors={fe.durationMinutes} hint={t("Each student's clock starts when they begin.")}>
            <input id="durationMinutes" name="durationMinutes" type="number" min={1} max={600} className="input" defaultValue={v.durationMinutes ?? "30"} aria-invalid={Boolean(fe.durationMinutes)} />
          </Field>
          <Field label={t("Pass marks (optional)")} name="passMarks" errors={fe.passMarks}>
            <input id="passMarks" name="passMarks" type="number" min={0} step={0.25} className="input" defaultValue={v.passMarks ?? ""} aria-invalid={Boolean(fe.passMarks)} />
          </Field>
        </div>
      </section>
      <SubmitButton pendingText={t("Saving…")}>{submitLabel}</SubmitButton>
    </form>
  );
}
