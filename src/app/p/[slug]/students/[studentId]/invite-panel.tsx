"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Check, Copy, Mail } from "lucide-react";
import type { InviteState } from "../actions";
import { useT } from "@/lib/i18n/client";

export function InvitePanel({
  action,
  defaultEmail,
  hasPending,
}: {
  action: (prev: InviteState, fd: FormData) => Promise<InviteState>;
  defaultEmail: string;
  hasPending: boolean;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const [copied, setCopied] = useState(false);

  return (
    <div className="space-y-3">
      <form action={formAction} className="space-y-3" noValidate>
        <label htmlFor="invite-email" className="block text-sm font-medium">{t("Student's email")}</label>
        <input id="invite-email" name="email" type="email" required className="input"
          defaultValue={state.values?.email ?? defaultEmail} aria-invalid={Boolean(state.fieldErrors?.email)} />
        {(state.fieldErrors?.email?.[0] ?? state.formError) && (
          <p role="alert" className="text-xs text-red-600">{t(state.fieldErrors?.email?.[0] ?? state.formError)}</p>
        )}
        <SubmitButton className="btn-primary w-full" pendingText={t("Creating invite…")}>
          <Mail />{hasPending || state.link ? t("Send a new invite") : t("Invite to portal")}
        </SubmitButton>
      </form>
      {state.link && (
        <div role="status" className="space-y-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
          <p>{state.emailed ? t("Invitation emailed to {email}.", { email: state.sentTo ?? "" }) : t("Invite created. Share this link with the student (e.g. by SMS or WhatsApp):")}</p>
          <div className="flex gap-2">
            <input readOnly value={state.link} className="input bg-surface text-xs" aria-label={t("Invitation link")} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn-secondary shrink-0"
              onClick={async () => { await navigator.clipboard.writeText(state.link!); setCopied(true); }}>
              {copied ? <><Check />{t("Copied")}</> : <><Copy />{t("Copy")}</>}
            </button>
          </div>
          <p className="text-xs text-green-800">{t("Only")}{" "}{state.sentTo}{" "}{t("can use this link. It works once and expires in 7 days. This link won't be shown again.")}</p>
        </div>
      )}
    </div>
  );
}
