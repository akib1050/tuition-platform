"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function ClassForm({
  action,
  subjects,
  subjectsHref,
  initial = {},
  initialSubjectIds = [],
  submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  subjects: { id: string; name: string }[];
  subjectsHref: string;
  initial?: Record<string, string>;
  initialSubjectIds?: string[];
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
        <div className="grid gap-5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label={t("Class or batch name")} name="name" errors={fe.name}>
              <input id="name" name="name" className="input" required maxLength={80} defaultValue={v.name ?? ""}
                placeholder={t("e.g. HSC Physics — Batch A")} aria-invalid={Boolean(fe.name)} />
            </Field>
          </div>
          <Field label={t("Session")} name="academicSession" errors={fe.academicSession} hint={t("e.g. 2026 or 2026–27")}>
            <input id="academicSession" name="academicSession" className="input" maxLength={30} defaultValue={v.academicSession ?? ""} />
          </Field>
        </div>
        <Field label={t("Schedule (optional)")} name="schedule" errors={fe.schedule} hint={t("Free text, e.g. Sun & Tue, 5–7 pm")}>
          <input id="schedule" name="schedule" className="input" maxLength={120} defaultValue={v.schedule ?? ""} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Start date (optional)")} name="startDate" errors={fe.startDate}>
            <input id="startDate" name="startDate" type="date" className="input" defaultValue={v.startDate ?? ""} />
          </Field>
          <Field label={t("End date (optional)")} name="endDate" errors={fe.endDate}>
            <input id="endDate" name="endDate" type="date" className="input" defaultValue={v.endDate ?? ""} aria-invalid={Boolean(fe.endDate)} />
          </Field>
        </div>
        <Field label={t("Description (optional)")} name="description" errors={fe.description}>
          <textarea id="description" name="description" rows={2} className="input" maxLength={500} defaultValue={v.description ?? ""} />
        </Field>
      </section>

      <fieldset className="card space-y-3">
        <legend className="sr-only">{t("Subjects")}</legend>
        <p className="font-medium" aria-hidden>{t("Subjects")}</p>
        {subjects.length === 0 ? (
          <p className="text-sm text-slate-500">{t("No subjects yet.")}{" "}<Link href={subjectsHref} className="link">{t("Add subjects")}</Link>{" "}{t("first, or skip this for now.")}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            {subjects.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="subjectIds" value={s.id} defaultChecked={initialSubjectIds.includes(s.id)}
                  className="h-4 w-4 rounded border-slate-300" />
                {s.name}
              </label>
            ))}
          </div>
        )}
        {fe.subjectIds && <p role="alert" className="text-xs text-red-600">{t(fe.subjectIds[0])}</p>}
      </fieldset>
      <SubmitButton pendingText={t("Saving…")}>{submitLabel}</SubmitButton>
    </form>
  );
}
