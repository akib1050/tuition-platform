# ADR 0008: Launch readiness choices

**Status:** Accepted · 2026-12-13

- **Hosting:** two documented paths, Vercel with managed Postgres in Singapore (recommended to start), or the Docker image (`output: "standalone"`). Same code for both.
- **Configuration:**
  - The server validates its config at boot (`src/lib/env.ts`). In production it insists on https `AUTH_URL`, an email server, and a real secret of 32+ characters.
  - `E2E=1` (test runner only) relaxes these checks.
- **Observability:**
  - JSON-line logs with secrets redacted.
  - Every server error is logged through `onRequestError`, with a `digest` that matches the reference shown on the error page.
  - `/api/health` checks the database for uptime monitors.
- **Rate limiting:**
  - A Postgres fixed-window counter (`RateLimit` table, one atomic upsert per check), so it works across instances and on serverless without Redis.
  - Applied to sign-in links (per email and per IP), invitations, invitation acceptance, join requests (per user and per portal), portal creation, slug checks, exam autosave and submit, and data export.
- **Headers:**
  - Strict CSP: `default-src 'self'`, no `unsafe-eval` in production, `frame-ancestors 'none'`.
  - Also HSTS, nosniff, X-Frame-Options and a minimal Permissions-Policy.
  - Inline scripts are allowed because Next.js needs them without a nonce setup. Moving to nonces is a later hardening step.
- **Accounts:**
  - Users can "sign out of all devices".
  - Platform admins can deactivate an account, which deletes its sessions, and the account is treated as signed out everywhere.
  - Platform-admin rights follow `PLATFORM_ADMIN_EMAILS` on every request. Removing an email takes the rights away at once, and the stored
    flag is cleared at that person's next sign-in. (Added 2026-12-21: before this, removing an email didn't revoke anything.)
- **Data rights:**
  - Owners can export their whole portal as JSON. Secrets and other tenants' data are excluded.
  - Deletion is an operator script with a dry run, a cascade delete and an audit entry.
- **Branding:**
  - A portal's brand colour re-themes the portal through CSS variables, but only if white text on it meets WCAG AA (4.5:1).
  - Portal links show a branded sign-in page with the portal's public name, logo and description only.
- **Legal:** Terms, Privacy and Support pages are **drafts that must be reviewed by a lawyer** before public launch.
- **Testing:**
  - Unit and integration tests run against real Postgres.
  - A Playwright end-to-end suite runs against a production build. Tests sign in by creating real sessions, so they don't depend on email.
  - There's a load-test script, and the production dependency audit runs in CI.
- **Payments: deferred.** The provider (SSLCommerz, bKash, Stripe…) and pricing are a business decision. `Tenant.subscriptionStatus` is already in place.
