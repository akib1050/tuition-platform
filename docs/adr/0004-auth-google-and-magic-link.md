# ADR 0004 — Auth.js v5: Google + email magic link, database sessions

**Status:** Accepted · 2026-12-13

- **Google** for teachers. A Google profile without `email_verified` is rejected. Linking Google to an existing account with the same
  email is allowed, because Google verifies the address.
- **Email magic link** (Nodemailer provider) for students without Google, and for local development. Links expire after 30 minutes.
  With no `EMAIL_SERVER` set in development, the link is printed to the console. In production, sign-in fails loudly.
- **Database sessions** (not JWT), so sessions can be revoked on the server and deactivated users (`isActive=false`) lose access right away.
- Student invitations (Phase 2) don't create a membership until they're accepted. Accepting, with either sign-in method, creates an
  ACTIVE student membership. Students can also ask to join by themselves: see ADR 0009.
