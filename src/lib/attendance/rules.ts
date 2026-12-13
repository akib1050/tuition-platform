/**
 * Attendance percentage rules (ADR 0005). Pure functions so the UI, reports and
 * tests all agree on one definition.
 *
 *   attended   = PRESENT + LATE
 *   considered = PRESENT + LATE + ABSENT     (EXCUSED is left out)
 *   rate       = attended / considered       (null when nothing to count)
 *
 * Records in cancelled sessions are never passed in.
 */
export const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
export type AttendanceStatusValue = (typeof ATTENDANCE_STATUSES)[number];

export const LOW_ATTENDANCE_THRESHOLD = 0.75;
/** Don't flag a student as "low" until there are at least this many counted sessions. */
export const LOW_ATTENDANCE_MIN_SESSIONS = 3;

export interface AttendanceSummary {
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
  attended: number;
  considered: number;
  rate: number | null;
}

export function emptySummary(): AttendanceSummary {
  return { present: 0, late: 0, absent: 0, excused: 0, total: 0, attended: 0, considered: 0, rate: null };
}

export function addToSummary(s: AttendanceSummary, status: AttendanceStatusValue, n = 1): AttendanceSummary {
  const next = { ...s, total: s.total + n };
  if (status === "PRESENT") next.present += n;
  else if (status === "LATE") next.late += n;
  else if (status === "ABSENT") next.absent += n;
  else next.excused += n;
  next.attended = next.present + next.late;
  next.considered = next.attended + next.absent;
  next.rate = next.considered > 0 ? next.attended / next.considered : null;
  return next;
}

export function summarize(statuses: Iterable<AttendanceStatusValue>): AttendanceSummary {
  let s = emptySummary();
  for (const st of statuses) s = addToSummary(s, st);
  return s;
}

export function isLowAttendance(s: AttendanceSummary) {
  return s.rate !== null && s.considered >= LOW_ATTENDANCE_MIN_SESSIONS && s.rate < LOW_ATTENDANCE_THRESHOLD;
}

export function formatRate(rate: number | null) {
  return rate === null ? "—" : `${Math.round(rate * 100)}%`;
}

export const STATUS_LABEL: Record<AttendanceStatusValue, string> = {
  PRESENT: "Present",
  ABSENT: "Absent",
  LATE: "Late",
  EXCUSED: "Excused",
};
