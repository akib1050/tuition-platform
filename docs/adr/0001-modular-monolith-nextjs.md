# ADR 0001 — One Next.js app (modular monolith)

**Status:** Accepted · 2026-12-13

The brief asks for a "Next.js backend and React frontend". Next.js is a React framework, so we ship **one Next.js App Router
application**: React Server Components and client components for the UI, and Server Actions plus Route Handlers for the backend.
Business logic lives in `src/server/services`, separate from the UI. That way it can be moved into a separate API later (mobile apps,
public API) without changing the tenant model.
