"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import type { PublishState } from "./actions";
import { useT } from "@/lib/i18n/client";

/** Stays mounted (disabled when there's nothing to publish) so its confirmation survives the refresh. */
export function PublishButton({
  action, label, className = "btn-primary", disabled = false,
}: { action: () => Promise<PublishState>; label: string; className?: string; disabled?: boolean }) {
  const t = useT();
  const [state, formAction] = useActionState<PublishState>(action, {});
  return (
    <form action={formAction} className="space-y-2">
      {disabled ? (
        <button type="button" className={className} disabled aria-disabled>{label}</button>
      ) : (
        <SubmitButton className={className} pendingText={t("Publishing…")}>{label}</SubmitButton>
      )}
      {state.message && <p role="status" className="text-sm text-green-700">✓ {t(state.message)}</p>}
      {state.error && <p role="alert" className="text-sm text-red-700">{t(state.error)}</p>}
    </form>
  );
}
