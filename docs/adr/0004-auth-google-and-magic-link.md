# ADR 0004 — Auth.js v5: Google + email magic link, database sessions

**Status:** Accepted · 2026-12-13

- **Google** for teachers. A Google profile without `email_verified` is rejected. Linking Google to an existing account with the same
  email is allowed, because Google verifies the address.
- **Email magic link** (Nodemailer provider) for students without Google, and for local development. Links expire after 30 minutes.
  With no `EMAIL_SERVER` set in development, the link is printed to the console. In production, sign-in fails loudly.
- **Database sessions** (not JWT), so sessions can be revoked on the server and deactivated users (`isActive=false`) lose access right away.
- Student invitations (Phase 2) will create an `INVITED` membership. The invite is accepted with either sign-in method.
