# ADR 0009: Student self-registration with teacher approval

**Status:** Accepted · 2026-12-21

Settles part of open decision 2 in §17 of the initiation document (how students get accounts). Invitations (ADR 0004) stay; this
adds a second way in.

- **Off by default.** Each portal owner turns it on in Settings ("Let students request to join"). Only owners can change it.
- **Public link:** `/join/<portal-address>`. When joining is off, or the portal is missing or suspended, the page shows the same
  "This join link isn't active" message, so the link reveals no more than the branded sign-in page already does.
- **Who is asking comes from the session.** The student must sign in first (Google or email link). Their email is their verified
  sign-in address, never a form field. They type their name, phone, guardian details and an optional message.
- **No access until approved.** A request (`JoinRequest`, status `PENDING`) grants nothing. Each person can have one open request per
  portal; a unique `pendingKey` (`<tenantId>:<userId>`, cleared when decided) enforces that in the database. People who already have
  a membership in the portal, of any status, can't ask.
- **Owners and teachers decide**, under Students → Join requests:
  - **Approve:** in one transaction, create the student record with the next automatic ID, or link an existing unlinked record with
    the same email (its open invitations are cancelled), add an ACTIVE student membership, and optionally enrol in classes.
    The student gets an in-app notification (emailed when email is configured).
  - **Reject:** with an optional reason, which the student sees on the join page and in an email. They may ask again.
  - Students can cancel their own waiting request.
- **Turning joining off** stops new requests. Waiting requests stay, and staff can still decide them.
- **Platform admins** see counts only (join requests in the last 30 days, waiting requests per portal), never who asked. This follows
  the rule in §3.1 that platform admins don't get casual access to tenant data. No separate admin app is needed.
- **Abuse limits:** 10 requests per user per hour and 100 per portal per hour. Every step writes an audit entry.
- **Not included:** approval rules (for example, auto-approve by email domain) and self-registration for teachers.
