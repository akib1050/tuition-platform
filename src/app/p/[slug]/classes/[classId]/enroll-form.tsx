"use client";

import { useActionState, useMemo, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { UserPlus } from "lucide-react";
import type { FormState } from "@/lib/forms/action-state";
import { useT } from "@/lib/i18n/client";

export function EnrollForm({
  action,
  students,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  students: { id: string; fullName: string; studentCode: string }[];
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return f ? students.filter((s) => s.fullName.toLowerCase().includes(f) || s.studentCode.toLowerCase().includes(f)) : students;
  }, [filter, students]);

  // Stay mounted when the list empties so the "Enrolled N students" confirmation survives the refresh.
  if (students.length === 0) {
    return (
      <div className="space-y-2">
        {state.success && <p role="status" className="text-xs text-green-700">{t(state.success)}</p>}
        <p className="text-sm text-slate-500">{t("All active students are already in this class.")}</p>
      </div>
    );
  }
  return (
    <form action={formAction} className="space-y-3">
      <label htmlFor="enroll-filter" className="sr-only">{t("Filter students")}</label>
      <input id="enroll-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Filter by name or ID")} className="input" />
      <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
        {students.map((s) => (
          <label key={s.id} className={`flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50 ${shown.includes(s) ? "" : "hidden"}`}>
            <input type="checkbox" name="studentIds" value={s.id} className="h-4 w-4 rounded border-slate-300" />
            <span>{s.fullName}</span>
            <span className="ml-auto text-xs text-slate-500">{s.studentCode}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="px-2 py-1.5 text-sm text-slate-500">{t("No matches.")}</p>}
      </div>
      {(state.formError || state.fieldErrors?.studentIds) && (
        <p role="alert" className="text-xs text-red-600">{t(state.fieldErrors?.studentIds?.[0] ?? state.formError)}</p>
      )}
      {state.success && <p role="status" className="text-xs text-green-700">{t(state.success)}</p>}
      <SubmitButton className="btn-primary w-full" pendingText={t("Enrolling…")}><UserPlus />{t("Enrol selected")}</SubmitButton>
    </form>
  );
}
