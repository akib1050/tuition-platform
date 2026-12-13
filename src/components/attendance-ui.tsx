import { formatRate, isLowAttendance, type AttendanceStatusValue, type AttendanceSummary } from "@/lib/attendance/rules";
import { T } from "@/lib/i18n/client";

const STATUS_STYLE: Record<AttendanceStatusValue, { cls: string; short: string; label: string }> = {
  PRESENT: { cls: "bg-green-50 text-green-800 ring-green-200", short: "P", label: "Present" },
  LATE: { cls: "bg-amber-50 text-amber-900 ring-amber-200", short: "L", label: "Late" },
  ABSENT: { cls: "bg-red-50 text-red-700 ring-red-200", short: "A", label: "Absent" },
  EXCUSED: { cls: "bg-slate-100 text-slate-700 ring-slate-200", short: "E", label: "Excused" },
};

export function StatusPill({ status }: { status: AttendanceStatusValue }) {
  const s = STATUS_STYLE[status];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ring-1 ring-inset ${s.cls}`}><T>{s.label}</T></span>;
}

/** Rate with a ⚠ marker (not colour alone) when attendance is low. */
export function RateText({ summary }: { summary: AttendanceSummary }) {
  const low = isLowAttendance(summary);
  return (
    <span className={`tabular-nums ${low ? "font-medium text-red-700" : ""}`}>
      {low && <span aria-hidden>⚠ </span>}
      {formatRate(summary.rate)}
      {low && <span className="sr-only">{" "}<T>{"(low attendance)"}</T></span>}
    </span>
  );
}

export function CountsLine({ summary }: { summary: AttendanceSummary }) {
  return (
    <span className="tabular-nums text-slate-600">
      {summary.present} P · {summary.late} L · {summary.absent} A{summary.excused ? ` · ${summary.excused} E` : ""}
    </span>
  );
}

/** A thin horizontal bar of the rate, with the 75% threshold marked. */
export function RateBar({ rate }: { rate: number | null }) {
  return (
    <div className="relative h-1.5 w-24 rounded-full bg-slate-100" aria-hidden>
      {rate !== null && <div className="h-1.5 rounded-full bg-[#2370cd]" style={{ width: `${Math.round(rate * 100)}%` }} />}
      <div className="absolute top-[-2px] h-2.5 w-px bg-slate-400" style={{ left: "75%" }} />
    </div>
  );
}

export function SummaryStats({ summary, label = "Attendance" }: { summary: AttendanceSummary; label?: string }) {
  const items = [
    { k: label, v: <RateText summary={summary} />, sub: <T params={{ a: summary.attended, b: summary.considered }}>{"{a} of {b} counted sessions"}</T> },
    { k: "Present", v: summary.present },
    { k: "Late", v: summary.late },
    { k: "Absent", v: summary.absent },
    { k: "Excused", v: summary.excused, sub: <T>{"not counted"}</T> },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-5">
      {items.map((i) => (
        <div key={i.k} className="card py-4">
          <p className="text-sm text-slate-500"><T>{i.k}</T></p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{i.v}</p>
          {i.sub && <p className="mt-0.5 text-xs text-slate-500">{i.sub}</p>}
        </div>
      ))}
    </div>
  );
}

export const RULES_NOTE = "Late counts as attended. Excused absences and cancelled classes are not counted. Below 75% (after 3+ sessions) is flagged as low.";
