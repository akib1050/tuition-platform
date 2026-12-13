# ADR 0007: Marking, results and notifications

**Status:** Accepted · 2026-12-13 (resolves open decision #8 in the initiation document)

**Automatic marking** (`src/lib/exams/marking.ts`, which has unit tests):
- Single choice and true/false: full marks for the correct option, otherwise 0.
- Multiple select: **all-or-nothing**. The selection must equal the key exactly. No partial credit, so guessing extra options never pays.
- Short and long answers: marked by hand, from 0 to the question's marks in steps of 0.25. A blank answer gets 0 automatically.

**Results.**
- Each finished submission gets one `Result`, created lazily and idempotently whenever marking data is read. At that point an
  answer row is made for every question, and objective or blank answers get `autoMarks`.
- Teachers can override any mark. `awardedMarks` is what counts.
- `pendingCount` is the number of answers still waiting for a teacher. Pass/fail is only decided when `pendingCount = 0`.

**Publishing.**
- Results can only be published **after the exam has ended**, so nobody still writing can see them.
- Publishing releases **only fully-marked results**: either all of them for the exam, or the ones chosen. The rest stay pending and their count is shown.
- Students only ever see `PUBLISHED` results, and only their own.

**Corrections.**
- Changing a published result increments `version`, writes a `result.corrected` audit entry (from/to marks), and notifies the student.
- A published result can't be left with unmarked answers.

**What students see:**
- Their score, percentage, pass/fail, overall remarks, and for each question their own answer, the marks awarded and the feedback.
- **Not the answer key.** Teachers often reuse questions.

**Notifications.**
- Every notification is in-app, tenant-scoped and private to one user.
- Events: exam published, rescheduled or cancelled (sent to enrolled students who have accounts); answers received; result published; result updated.
- Titles and bodies never contain marks.
- If `EMAIL_SERVER` is set, notifications are also emailed. That happens after the response (`after()`), only for notifications under an hour old, with
  an atomic claim on `emailedAt` so the same email is never sent twice. In-app notifications are the main record.
