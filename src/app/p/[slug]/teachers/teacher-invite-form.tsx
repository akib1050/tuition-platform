"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Mail } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { useT } from "@/lib/i18n/client";
import type { InviteState } from "../students/actions";

export function TeacherInviteForm({ action }: { action: (prev: InviteState, fd: FormData) => Promise<InviteState> }) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const [copied, setCopied] = useState<string | null>(null);
  const error = state.fieldErrors?.email?.[0] ?? state.formError;

  return (
    <div className="space-y-3">
      <form action={formAction} className="flex flex-wrap items-end gap-2" noValidate>
        <div className="min-w-60 flex-1 space-y-1.5">
          <label htmlFor="teacher-email" className="block text-sm font-medium">{t("Teacher's email")}</label>
          <input id="teacher-email" name="email" type="email" required className="input" autoComplete="off"
            defaultValue={state.values?.email} aria-invalid={Boolean(error)} placeholder={t("teacher@example.com")} />
        </div>
        <SubmitButton className="btn-primary" pendingText={t("Creating invite…")}><Mail />{t("Invite teacher")}</SubmitButton>
      </form>
      {error && <p role="alert" className="text-xs text-red-600">{t(error)}</p>}
      {state.link && (
        <div role="status" className="space-y-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
          <p>{state.emailed ? t("Invitation emailed to {email}.", { email: state.sentTo ?? "" }) : t("Invite created. Share this link with the teacher:")}</p>
          <div className="flex gap-2">
            <input readOnly value={state.link} className="input bg-surface text-xs" aria-label={t("Invitation link")} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn-secondary shrink-0"
              onClick={async () => { await navigator.clipboard.writeText(state.link!); setCopied(state.link!); }}>
              {copied === state.link ? <><Check />{t("Copied")}</> : <><Copy />{t("Copy")}</>}
            </button>
          </div>
          <p className="text-xs text-green-800">{t("Only {email} can use this link. It works once and expires in 7 days. This link won't be shown again.", { email: state.sentTo ?? "" })}</p>
        </div>
      )}
    </div>
  );
}
