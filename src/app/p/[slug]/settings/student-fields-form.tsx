"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function StudentFieldsForm({
  action,
  options,
  selected,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  options: { value: string; label: string }[];
  selected: string[];
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="card mt-6 space-y-4">
      <div>
        <h2 className="font-medium">{t("Student permissions")}</h2>
        <p className="mt-1 text-sm text-slate-600">{t("Which details students may update on their own profile. Everything else only you can change.")}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="fields" value={o.value} defaultChecked={selected.includes(o.value)} className="h-4 w-4 rounded border-slate-300" />
            {t(o.label)}
          </label>
        ))}
      </div>
      {state.formError && <p role="alert" className="text-xs text-red-600">{t(state.formError)}</p>}
      {state.success && <p role="status" className="text-xs text-green-700">{t(state.success)}</p>}
      <SubmitButton className="btn-secondary" pendingText={t("Saving…")}>{t("Save permissions")}</SubmitButton>
    </form>
  );
}
