"use client";

import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function JoinSettingsForm({
  action,
  allowed,
  joinLink,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  allowed: boolean;
  joinLink: string;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const [copied, setCopied] = useState(false);
  const on = state.values ? state.values.allow === "on" : allowed;

  return (
    <form action={formAction} className="card mt-6 space-y-4">
      <div>
        <h2 className="font-medium">{t("Student sign-up")}</h2>
        <p className="mt-1 text-sm text-slate-600">{t("Let students ask to join with a link you share. You or a teacher approve each request before they get in.")}</p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="allow" defaultChecked={allowed} className="h-4 w-4 rounded border-slate-300" />
        {t("Let students request to join")}
      </label>
      {on && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">{t("Join link")}</p>
          <div className="flex gap-2">
            <input readOnly value={joinLink} className="input bg-surface text-xs" aria-label={t("Join link")} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn-secondary shrink-0"
              onClick={async () => { await navigator.clipboard.writeText(joinLink); setCopied(true); }}>
              {copied ? <><Check />{t("Copied")}</> : <><Copy />{t("Copy")}</>}
            </button>
          </div>
          <p className="text-xs text-slate-500">{t("Anyone with this link can ask to join. Nobody gets in until you approve them.")}</p>
        </div>
      )}
      {state.formError && <p role="alert" className="text-xs text-red-600">{t(state.formError)}</p>}
      {state.success && <p role="status" className="text-xs text-green-700">{t(state.success)}</p>}
      <SubmitButton className="btn-secondary" pendingText={t("Saving…")}>{t("Save sign-up setting")}</SubmitButton>
    </form>
  );
}
