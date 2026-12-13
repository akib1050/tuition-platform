# ADR 0006: Online exam policy

**Status:** Accepted · 2026-12-13 (resolves open decisions #6 and #7 in the initiation document)

**Lifecycle.**
- An exam goes `DRAFT` → `PUBLISHED` → (`CLOSED` | `CANCELLED`).
- The state students see is worked out from the clock: *scheduled* before `startsAt`, *open* until `endsAt`, then *ended*.
- Students only ever see published or closed exams for classes they're actively enrolled in.
- Drafts can be deleted. A published exam can only be cancelled.

**Editing.**
- Questions can only be changed while the exam is a draft.
- A published exam can be rescheduled, or moved back to draft, only before it opens and only if nobody has started it.
- Total marks are recalculated whenever a question changes.

**Attempts.**
- Each student gets one attempt (`@@unique([examId, studentId])`).
- Starting an attempt is idempotent. A double click or reconnect resumes the same attempt.
- The personal deadline is `min(startedAt + duration, endsAt)`, fixed when the attempt starts.

**Time is enforced on the server.**
- Saves and submits are accepted until `deadline + 30 s`. The grace period allows for network latency.
- After that, new answers are refused and the attempt becomes `AUTO_SUBMITTED` with its last saved answers, stamped at the deadline.
- Abandoned attempts are finalised lazily by any read: a student's list, a teacher's submissions, or a review.
- When the browser's timer runs out, it submits the latest answers itself, and those are also labelled `AUTO_SUBMITTED`.
- The browser countdown is corrected using the server's clock, so a wrong clock on the device doesn't matter.
- Ending an exam early (`CLOSED`) submits every attempt still in progress.

**Late submissions** are not allowed beyond the grace period. Teachers re-opening an individual attempt is deferred.

**Question types (all in the first release):**
- Single choice, multiple select and true/false (stored as two options): these can be marked automatically in Phase 5.
- Short answer (≤ 500 characters) and long answer (≤ 10,000 characters): marked by hand. They can have a model answer for teachers.

**Answer keys never leave the server for students.** The student queries pick only `id` and `text` for options, and never
include `modelAnswer`. Tests assert that the serialised attempt contains neither field.

**Autosave.**
- Choices save immediately. Text saves when the field loses focus.
- Everything also saves every 10 s, when the tab is hidden, and when the connection comes back.
- Only one save runs at a time. Failed saves are retried.
- Browser-based exams can't prevent cheating, and proctoring is out of scope.
