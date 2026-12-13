# ADR 0005: Attendance rules

**Status:** Accepted · 2026-12-13 (resolves open decision #5 in the initiation document)

- **One session per class per calendar date.** This is enforced by `@@unique([classId, date])`. Each student gets one record per
  session (`@@unique([sessionId, studentId])`). If a portal later needs several sessions a day, add a `sessionNumber` to the
  unique key.
- **Dates are calendar dates in the portal's time zone.** They're stored as SQL `DATE`. "Today" is worked out with the portal's time zone,
  never the server's. Attendance can't be taken for future dates.
- **Statuses:** `PRESENT`, `LATE`, `ABSENT`, `EXCUSED`.
- **Percentage:** `(PRESENT + LATE) / (PRESENT + LATE + ABSENT)`. `EXCUSED` is left out of both the top and bottom of the
  calculation. If every record is excused, the rate is shown as "—".
- **Cancelled classes / holidays:** the session is flagged `cancelled`. Its records (if any) are kept but excluded from all
  reports, and new marks are blocked until the cancellation is undone.
- **Low attendance:** below 75%, once a student has at least 3 counted sessions.
- **Who can be marked:** students with an ACTIVE enrolment and ACTIVE status, plus anyone who already has a record in that
  session. That way past records stay correctable after a student leaves the class.
- **Audit:** every create or change writes an append-only `AttendanceRecordChange` (from/to status and remark, who, when).
  Each save also writes one `AuditLog` summary entry. Nothing in the app edits or deletes history.

The single source of truth for the maths is `src/lib/attendance/rules.ts`, which has unit tests.
