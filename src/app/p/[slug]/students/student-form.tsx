"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function StudentForm({
  action,
  initial = {},
  submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: Record<string, string>;
  submitLabel: string;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const v = { ...initial, ...(state.values ?? {}) };
  const fe = state.fieldErrors ?? {};
  const input = (name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input id={name} name={name} className="input" defaultValue={v[name] ?? ""} aria-invalid={Boolean(fe[name])} {...props} />
  );

  return (
    <form action={formAction} className="max-w-2xl space-y-6" noValidate>
      {state.formError && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{t(state.formError)}</p>}
      <section className="card space-y-5">
        <h2 className="font-medium">{t("Student")}</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label={t("Full name")} name="fullName" errors={fe.fullName}>{input("fullName", { required: true, maxLength: 100 })}</Field>
          </div>
          <Field label={t("Student ID")} name="studentCode" errors={fe.studentCode} hint={t("Leave blank to auto-number (S-0001…).")}>
            {input("studentCode", { maxLength: 20, placeholder: "Auto" })}
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Email")} name="email" errors={fe.email} hint={t("Needed to invite the student to the portal.")}>
            {input("email", { type: "email" })}
          </Field>
          <Field label={t("Phone")} name="phone" errors={fe.phone}>{input("phone", { type: "tel" })}</Field>
          <Field label={t("Date of birth")} name="dateOfBirth" errors={fe.dateOfBirth}>{input("dateOfBirth", { type: "date" })}</Field>
          <Field label={t("Joining date")} name="joinedOn" errors={fe.joinedOn} hint={t("Defaults to today.")}>{input("joinedOn", { type: "date" })}</Field>
        </div>
        <Field label={t("Address")} name="address" errors={fe.address}>{input("address", { maxLength: 300 })}</Field>
      </section>
      <section className="card space-y-5">
        <h2 className="font-medium">{t("Guardian (optional)")}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t("Guardian name")} name="guardianName" errors={fe.guardianName}>{input("guardianName")}</Field>
          <Field label={t("Guardian phone")} name="guardianPhone" errors={fe.guardianPhone}>{input("guardianPhone", { type: "tel" })}</Field>
        </div>
      </section>
      <section className="card space-y-5">
        <Field label={t("Private notes (visible to teachers only)")} name="notes" errors={fe.notes}>
          <textarea id="notes" name="notes" rows={3} className="input" defaultValue={v.notes ?? ""} maxLength={1000} />
        </Field>
      </section>
      <SubmitButton pendingText={t("Saving…")}>{submitLabel}</SubmitButton>
    </form>
  );
}
