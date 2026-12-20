# ADR 0010: Several teachers per portal, and plans set by hand

**Status:** Accepted · 2026-12-21

Settles open decisions 1 and 4 in §17 of the initiation document (one teacher or several; inviting teachers in the MVP).

## Teachers

- **A portal can have several teachers.** The owner invites them from the new **Teachers** page, by email.
  - It reuses the invitation system from ADR 0004 (`Invitation.role = TEACHER`): single use, 7 days, only a hash of the token is
    stored, and it only works for the invited email. With no email server, the owner copies the link instead.
  - Accepting creates an ACTIVE `TEACHER` membership and a teacher profile (named from the sign-in name, editable in My profile).
  - Re-inviting someone cancels their earlier link. The owner's email, a student's email in the same portal, and current teachers
    are refused. One account can't be both a teacher and a student in the same portal.
- **What teachers can do:** everything an owner can, except portal settings, data export, and managing teachers.
  - That means every teacher sees every class in the portal. Limiting teachers to their own classes is a possible later change; the
    class–teacher link already exists for it.
- **Turning a teacher's access off** (owner only) sets the membership to DISABLED, so they lose access on their next request. Their past
  work (attendance, marks) stays. Turning it back on, or inviting them again, restores access. The owner can't turn off themselves.
- **Class teachers:** on a class's page, owners and teachers choose which teachers teach it (§5.4). The creator is still added by default.
  The section appears once a portal has more than one teacher.
- Every step writes an audit entry (`teacher.invited`, `teacher.joined`, `teacher.disabled`, `teacher.reactivated`, `class.teachers_updated`).

## Plans

- Until online payments are built (ADR 0008), a **platform admin sets each portal's plan by hand** on the portal's admin page:
  Trial, Paid (active), Payment overdue, or Cancelled (`Tenant.subscriptionStatus`).
- It's a record for the platform team only. **Nothing in the app is limited by plan yet.** Deciding what each plan allows is open decision 9.
- Each change is audited (`tenant.plan_changed`) and listed under Security events in the admin area, together with portal data exports.
