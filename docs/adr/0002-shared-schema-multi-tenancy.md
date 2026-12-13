# ADR 0002 — Shared database, shared tables, `tenantId` column

**Status:** Accepted · 2026-12-13

- All tenants share one PostgreSQL database. Every tenant-owned table has `tenantId`, and unique constraints include it where relevant.
- `User` is a global identity. `Membership (tenantId, userId, role, status)` grants access to a portal, so one email can belong to
  several portals.
- A tenant context is built only on the server, from the session user plus an ACTIVE membership in an ACTIVE tenant. A request
  for another tenant's portal looks exactly like a request for a portal that doesn't exist (404).
- Platform admins are a flag on `User`. They do **not** get access to a portal unless they're given a membership.
- Future: add PostgreSQL Row-Level Security as defence in depth once the data-access layer has settled.
