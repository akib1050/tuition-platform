"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { CheckCheck, ListChecks, Save } from "lucide-react";
import type { AttendanceStatusValue } from "@/lib/attendance/rules";
import type { SaveState } from "../actions";
import { useT } from "@/lib/i18n/client";

const OPTIONS: { value: AttendanceStatusValue; short: string; label: string; on: string }[] = [
  { value: "PRESENT", short: "P", label: "Present", on: "bg-green-600 text-white ring-green-600" },
  { value: "LATE", short: "L", label: "Late", on: "bg-amber-400 text-stone-900 ring-amber-400" },
  { value: "ABSENT", short: "A", label: "Absent", on: "bg-red-600 text-white ring-red-600" },
  { value: "EXCUSED", short: "E", label: "Excused", on: "bg-slate-500 text-white ring-slate-500" },
];

export interface SheetRow {
  studentId: string;
  fullName: string;
  studentCode: string;
  onRoster: boolean;
  status: AttendanceStatusValue | null;
  remark: string | null;
  recordId: string | null;
  edits: number;
}

export function AttendanceSheet({
  action, rows, topic, note, historyBase,
}: {
  action: (prev: SaveState, fd: FormData) => Promise<SaveState>;
  rows: SheetRow[];
  topic: string;
  note: string;
  historyBase: string;
}) {
  const t = useT();
  const [state, formAction] = useActionState(action, {});
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatusValue | undefined>>(
    () => Object.fromEntries(rows.map((r) => [r.studentId, r.status ?? undefined])),
  );
  const counts = useMemo(() => {
    const c = { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0, unmarked: 0 };
    for (const r of rows) {
      const s = statuses[r.studentId];
      if (s) c[s]++;
      else c.unmarked++;
    }
    return c;
  }, [rows, statuses]);

  const markAll = (value: AttendanceStatusValue, onlyUnmarked: boolean) =>
    setStatuses((prev) => Object.fromEntries(rows.map((r) => [r.studentId, onlyUnmarked && prev[r.studentId] ? prev[r.studentId] : value])));

  if (rows.length === 0) {
    return <p className="card text-sm text-slate-600">{t("No students are enrolled in this class. Enrol students first.")}</p>;
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="card grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="topic" className="block text-sm font-medium">{t("Topic covered (optional)")}</label>
          <input id="topic" name="topic" defaultValue={topic} maxLength={200} className="input mt-1.5" placeholder={t("e.g. Newton's laws")} />
        </div>
        <div>
          <label htmlFor="note" className="block text-sm font-medium">{t("Note (optional)")}</label>
          <input id="note" name="note" defaultValue={note} maxLength={1000} className="input mt-1.5" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600" aria-live="polite">
          <span className="tabular-nums">{counts.PRESENT}</span>{" "}{t("present ·")}{" "}<span className="tabular-nums">{counts.LATE}</span>{" "}{t("late ·")}{" "}
          <span className="tabular-nums">{counts.ABSENT}</span>{" "}{t("absent ·")}{" "}<span className="tabular-nums">{counts.EXCUSED}</span>{" "}{t("excused")}{counts.unmarked > 0 && <strong className="text-amber-800"> · {counts.unmarked}{" "}{t("not marked")}</strong>}
        </p>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={() => markAll("PRESENT", true)}><ListChecks />{t("Mark rest present")}</button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => markAll("PRESENT", false)}><CheckCheck />{t("All present")}</button>
        </div>
      </div>

      <div className="card divide-y divide-slate-100 p-0">
        {rows.map((r) => {
          const current = statuses[r.studentId];
          return (
            <fieldset key={r.studentId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <legend className="sr-only">{r.fullName}</legend>
              <input type="hidden" name="studentId" value={r.studentId} />
              <div className="min-w-40 flex-1">
                <p className="text-sm font-medium">{r.fullName}</p>
                <p className="text-xs text-slate-500">
                  {r.studentCode}
                  {!r.onRoster && " · no longer enrolled"}
                  {r.edits > 0 && r.recordId && (
                    <> · <Link href={`${historyBase}/${r.recordId}`} className="link">{t("edited")}{" "}{r.edits}×</Link></>
                  )}
                </p>
              </div>
              <div className="flex gap-1.5" role="radiogroup" aria-label={`Status for ${r.fullName}`}>
                {OPTIONS.map((o) => {
                  const on = current === o.value;
                  return (
                    <label key={o.value} title={t(o.label)}
                      className={`flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg px-2.5 text-sm font-medium ring-1 ring-inset transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600 ${on ? o.on : "bg-surface text-slate-600 ring-slate-300 hover:bg-slate-50"}`}>
                      <input type="radio" className="sr-only" name={`status:${r.studentId}`} value={o.value} checked={on}
                        onChange={() => setStatuses((p) => ({ ...p, [r.studentId]: o.value }))} />
                      <span aria-hidden>{o.short}</span>
                      <span className="sr-only">{t(o.label)}</span>
                      <span aria-hidden className="ml-1 hidden text-xs font-normal sm:inline">{t(o.label)}</span>
                    </label>
                  );
                })}
              </div>
              <label className="sr-only" htmlFor={`remark-${r.studentId}`}>{t("Remark for")}{" "}{r.fullName}</label>
              <input id={`remark-${r.studentId}`} name={`remark:${r.studentId}`} defaultValue={r.remark ?? ""} maxLength={200}
                placeholder={t("Remark")} className="input w-full py-1.5 sm:w-44" />
            </fieldset>
          );
        })}
      </div>

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur">
        <SubmitButton pendingText={t("Saving…")}><Save />{t("Save attendance")}</SubmitButton>
        {state.success && <p role="status" className="text-sm text-green-700">✓ {t(state.success)}</p>}
        {(state.formError || state.fieldErrors) && (
          <p role="alert" className="text-sm text-red-700">
            {Object.values(state.fieldErrors ?? {})[0]?.[0] ?? state.formError}
          </p>
        )}
        {counts.unmarked > 0 && !state.success && <p className="text-xs text-slate-500">{t("Unmarked students are left blank.")}</p>}
      </div>
    </form>
  );
}
