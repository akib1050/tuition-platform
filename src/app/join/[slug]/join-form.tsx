"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function JoinForm({
  action,
  defaultName,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  defaultName: string;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const v = state.values ?? { fullName: defaultName };
  const fe = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.formError && !Object.keys(fe).length && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t(state.formError)}</p>
      )}
      <Field label={t("Your full name")} name="fullName" errors={fe.fullName}>
        <input id="fullName" name="fullName" className="input" required maxLength={100} autoComplete="name"
          defaultValue={v.fullName} aria-invalid={Boolean(fe.fullName)} />
      </Field>
      <Field label={t("Phone (optional)")} name="phone" errors={fe.phone}>
        <input id="phone" name="phone" type="tel" className="input" maxLength={30} autoComplete="tel"
          defaultValue={v.phone} placeholder={t("+880 1XXX-XXXXXX")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("Guardian name (optional)")} name="guardianName" errors={fe.guardianName}>
          <input id="guardianName" name="guardianName" className="input" maxLength={100} defaultValue={v.guardianName} />
        </Field>
        <Field label={t("Guardian phone (optional)")} name="guardianPhone" errors={fe.guardianPhone}>
          <input id="guardianPhone" name="guardianPhone" type="tel" className="input" maxLength={30} defaultValue={v.guardianPhone} />
        </Field>
      </div>
      <Field label={t("Message to your teacher (optional)")} name="message" errors={fe.message}
        hint={t("For example, which class or batch you're joining.")}>
        <textarea id="message" name="message" rows={3} className="input" maxLength={500} defaultValue={v.message} />
      </Field>
      <SubmitButton className="btn-primary w-full" pendingText={t("Sending…")}><Send />{t("Send request")}</SubmitButton>
    </form>
  );
}
