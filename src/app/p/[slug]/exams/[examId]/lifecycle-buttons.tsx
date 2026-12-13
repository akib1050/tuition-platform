"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import type { LifecycleState } from "../actions";
import { useT } from "@/lib/i18n/client";

type Op = "publish" | "unpublish" | "close" | "cancel" | "delete";
const CONFIRM: Partial<Record<Op, string>> = {
  close: "End the exam now? Students still writing will have their saved answers submitted.",
  cancel: "Cancel this exam? Students will no longer see it. This can't be undone.",
  delete: "Delete this draft and all its questions?",
};
const LABEL: Record<Op, string> = { publish: "Publish exam", unpublish: "Move back to draft", close: "End exam now", cancel: "Cancel exam", delete: "Delete draft" };
const STYLE: Record<Op, string> = { publish: "btn-primary", unpublish: "btn-secondary", close: "btn-secondary", cancel: "btn-danger", delete: "btn-danger" };

export function LifecycleButton({ op, action }: { op: Op; action: (prev: LifecycleState) => Promise<LifecycleState> }) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const [confirming, setConfirming] = useState(false);
  const needsConfirm = Boolean(CONFIRM[op]);
  return (
    <div>
      {needsConfirm && !confirming ? (
        <button type="button" className={STYLE[op]} onClick={() => setConfirming(true)}>{t(LABEL[op])}</button>
      ) : (
        <form action={formAction} className="flex flex-wrap items-center gap-2">
          {needsConfirm && <span className="text-sm text-slate-700">{t(CONFIRM[op])}</span>}
          <SubmitButton className={STYLE[op]} pendingText={t("Working…")}>{needsConfirm ? `Yes, ${LABEL[op].toLowerCase()}` : LABEL[op]}</SubmitButton>
          {needsConfirm && <button type="button" className="btn-secondary" onClick={() => setConfirming(false)}>{t("Keep it")}</button>}
        </form>
      )}
      {state.error && (
        <div role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          <p>{t(state.error)}</p>
          {state.problems && <ul className="mt-1 list-inside list-disc">{state.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}
