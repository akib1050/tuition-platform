"use client";

import { useActionState, useEffect, useRef } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Plus } from "lucide-react";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

export function AddSubjectForm({ action }: { action: Action }) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (state.success) ref.current?.focus(); }, [state]);
  const err = state.fieldErrors?.name?.[0] ?? state.fieldErrors?.code?.[0] ?? state.formError;
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label htmlFor="new-subject" className="sr-only">{t("Subject name")}</label>
        <input ref={ref} id="new-subject" name="name" required maxLength={60} placeholder={t("Subject name, e.g. Physics")}
          className="input max-w-xs" defaultValue={state.success ? "" : state.values?.name} aria-invalid={Boolean(err)} />
        <label htmlFor="new-code" className="sr-only">{t("Code (optional)")}</label>
        <input id="new-code" name="code" maxLength={20} placeholder={t("Code (optional)")} className="input w-40"
          defaultValue={state.success ? "" : state.values?.code} />
        <SubmitButton pendingText={t("Adding…")}><Plus />{t("Add subject")}</SubmitButton>
      </div>
      {err && <p role="alert" className="text-xs text-red-600">{err}</p>}
      {state.success && <p role="status" className="text-xs text-green-700">{t(state.success)}</p>}
    </form>
  );
}

export function RenameSubjectForm({ action, name, code }: { action: Action; name: string; code: string }) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const err = state.fieldErrors?.name?.[0] ?? state.formError;
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`n-${name}`}>{t("Name")}</label>
      <input id={`n-${name}`} name="name" defaultValue={state.values?.name ?? name} maxLength={60} className="input w-48 py-1.5" aria-invalid={Boolean(err)} />
      <label className="sr-only" htmlFor={`c-${name}`}>{t("Code")}</label>
      <input id={`c-${name}`} name="code" defaultValue={state.values?.code ?? code} maxLength={20} placeholder={t("Code")} className="input w-28 py-1.5" />
      <SubmitButton className="btn-secondary btn-sm" pendingText={t("Saving…")}>{t("Save")}</SubmitButton>
      {err && <span role="alert" className="text-xs text-red-600">{err}</span>}
      {state.success && <span role="status" className="text-xs text-green-700">{t(state.success)}</span>}
    </form>
  );
}
