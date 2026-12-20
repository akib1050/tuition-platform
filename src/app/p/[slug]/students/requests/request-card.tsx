"use client";

import { useActionState } from "react";
import { Check, X } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { useT } from "@/lib/i18n/client";
import type { FormState } from "@/lib/forms/action-state";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

export interface RequestView {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  message: string | null;
  requestedOn: string;
  matches: { id: string; studentCode: string; fullName: string }[];
}

export function RequestCard({
  request: r,
  classes,
  approve,
  reject,
}: {
  request: RequestView;
  classes: { id: string; label: string }[];
  approve: Action;
  reject: Action;
}) {
  const t = useT();
  // On success the action redirects and the page shows the outcome; state here only ever holds errors.
  const [approved, approveAction] = useActionState(approve, {});
  const [rejected, rejectAction] = useActionState(reject, {});

  const error = approved.formError ?? rejected.formError;
  const fieldError = approved.fieldErrors?.classIds?.[0] ?? approved.fieldErrors?.linkStudentId?.[0] ?? rejected.fieldErrors?.reason?.[0];

  return (
    <li className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{r.fullName}</p>
          <p className="text-sm text-slate-600">{r.email}{r.phone && ` · ${r.phone}`}</p>
          {(r.guardianName || r.guardianPhone) && (
            <p className="text-sm text-slate-600">{t("Guardian:")}{" "}{[r.guardianName, r.guardianPhone].filter(Boolean).join(" · ")}</p>
          )}
        </div>
        <p className="text-xs text-slate-500">{t("Asked on {date}", { date: r.requestedOn })}</p>
      </div>
      {r.message && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">“{r.message}”</p>}

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t(fieldError ?? error)}</p>}

      <form action={approveAction} className="space-y-3">
        {r.matches.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor={`link-${r.id}`} className="block text-sm font-medium">{t("Student record")}</label>
            <select id={`link-${r.id}`} name="linkStudentId" className="input" defaultValue={r.matches[0].id}>
              {r.matches.map((m) => (
                <option key={m.id} value={m.id}>{t("Link to existing record {code} · {name}", { code: m.studentCode, name: m.fullName })}</option>
              ))}
              <option value="new">{t("Create a new student record")}</option>
            </select>
            <p className="text-xs text-slate-500">{t("You already added a student with this email who hasn't signed in yet.")}</p>
          </div>
        )}
        {classes.length > 0 && (
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium">{t("Enrol in classes (optional)")}</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {classes.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="classIds" value={c.id} className="h-4 w-4 rounded border-slate-300" />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <SubmitButton className="btn-primary" pendingText={t("Approving…")}><Check />{t("Approve")}</SubmitButton>
      </form>

      <details className="group">
        <summary className="cursor-pointer text-sm text-slate-600 hover:text-slate-900">{t("Reject…")}</summary>
        <form action={rejectAction} className="mt-3 space-y-2">
          <label htmlFor={`reason-${r.id}`} className="block text-sm font-medium">{t("Reason (optional, shown to the student)")}</label>
          <textarea id={`reason-${r.id}`} name="reason" rows={2} maxLength={300} className="input" defaultValue={rejected.values?.reason} />
          <SubmitButton className="btn-secondary" pendingText={t("Rejecting…")}><X />{t("Reject request")}</SubmitButton>
        </form>
      </details>
    </li>
  );
}
