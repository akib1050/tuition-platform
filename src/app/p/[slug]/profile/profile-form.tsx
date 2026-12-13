"use client";

import { useActionState } from "react";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export interface ProfileField {
  name: string;
  label: string;
  type?: "text" | "tel" | "textarea";
  maxLength?: number;
}

export function ProfileForm({
  action,
  fields,
  initial,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  fields: ProfileField[];
  initial: Record<string, string>;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const v = { ...initial, ...(state.values ?? {}) };
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t(state.formError)}</p>}
      {state.success && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{t(state.success)}</p>}
      {fields.map((f) => (
        <Field key={f.name} label={t(f.label)} name={f.name} errors={fe[f.name]}>
          {f.type === "textarea" ? (
            <textarea id={f.name} name={f.name} rows={3} maxLength={f.maxLength} className="input" defaultValue={v[f.name] ?? ""} />
          ) : (
            <input id={f.name} name={f.name} type={f.type ?? "text"} maxLength={f.maxLength} className="input"
              defaultValue={v[f.name] ?? ""} aria-invalid={Boolean(fe[f.name])} />
          )}
        </Field>
      ))}
      <SubmitButton pendingText={t("Saving…")}>{t("Save profile")}</SubmitButton>
    </form>
  );
}
