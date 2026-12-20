# TuitionHub — multi-tenant tuition management platform

One Next.js app that many teachers and coaching centres share. Each one gets a private portal at `/p/<portal-address>`.
The full requirements are in [`tuition_platform_project_initiation.md`](./tuition_platform_project_initiation.md).

**Status: Phases 1–6 are done. The code is ready for launch. See `docs/launch-checklist.md` for the steps that need your accounts and decisions.**

- **Phase 1 (secure foundation):**
  - Google and email magic-link sign-in.
  - Portal creation wizard.
  - Routing by portal, with access checked against portal membership.
  - Owner settings page.
  - Platform admin page: list portals, suspend, reactivate.
  - Audit log.
- **Phase 2 (students and classes):**
  - Subjects.
  - Classes and batches with a session, schedule and dates.
  - Student records, with automatic IDs (S-0001…), search, filters and pagination.
  - Enrolment, and removing students from a class.
  - Student invitations. A link works once, lasts 7 days, and only works for the email it was sent to. It's sent by email, or you can copy it to share by SMS or WhatsApp.
  - Inactive or archived students lose portal access.
  - Teacher and student profiles. Owners choose which fields students may edit.
  - Teacher and student dashboards.
- **Phase 3 (attendance):**
  - Take attendance per class and day: present, late, absent or excused, plus remarks, "mark rest present" and the topic covered.
  - Mark a class day as not held (holiday).
  - Corrections keep a full edit history.
  - Attendance history with class and date-range filters.
  - A class report with a rate trend line, a status breakdown chart, per-student rates and low-attendance flags.
  - Attendance on each student's page, and a "My attendance" page for students.
  - Dashboard reminders for classes not marked today.
  - The rules are in `docs/adr/0005-attendance-rules.md`.
- **Phase 4 (online exams):**
  - Exams with instructions, a class and subject, an opening and closing time in the portal's time zone, a time allowed and pass marks.
  - Five question types, with reordering, a preview of what students see, and publish, unpublish, end-early and cancel.
  - Students take exams on a timed screen. The countdown is corrected using the server's clock, answers autosave, and a lost connection can be resumed.
  - When time runs out, the saved answers are submitted automatically.
  - Every deadline is enforced on the server, and answer keys are never sent to students.
  - Teachers see each submission's status and can review every answer against the key.
  - The policy is in `docs/adr/0006-online-exam-policy.md`.
- **Phase 5 (marking, results, notifications):**
  - Automatic marking for choice questions. Hand-marking for written answers, with feedback per question and overall remarks.
  - "Save & mark next" to move through the class quickly, with pass/fail and class statistics.
  - Publishing after the exam ends, fully marked results only.
  - Corrections to published results are versioned, recorded and sent to the student.
  - Students get a results page and a detailed result for each exam.
  - A notification bell and notification centre for exams and results, with optional email.
  - The rules are in `docs/adr/0007-marking-results-notifications.md`.
- **Phase 6 (launch readiness):**
  - Config validated at boot, a health endpoint, JSON logs and error pages.
  - Rate limiting, a strict CSP, sign out everywhere, and account deactivation.
  - Draft Terms, Privacy and Support pages, a branded sign-in page per portal, and brand theming.
  - Platform admin usage stats, a detail page per portal, and security events.
  - Owner data export and an operator script for deleting a portal.
  - Backup, restore and verify scripts (the restore drill passed).
  - A Docker image and a deployment guide.
  - A Playwright end-to-end suite, a load test and a dependency audit, all in CI.
  - See `docs/deployment.md`, `docs/runbooks/`, `docs/load-test.md` and `docs/adr/0008-launch-readiness.md`.
- **Student sign-up (after Phase 6):**
  - Owners can turn on "Let students request to join" in Settings and share the link `/join/<portal-address>`. It's off by default.
  - A student signs in, sends their details, and waits. They get no portal access until an owner or teacher approves.
  - Students → Join requests: approve (creates the student record, or links one you already added with the same email, and can enrol
    them in classes) or reject with an optional reason the student sees.
  - Platform admins see join-request counts only, never who asked.
  - The rules are in `docs/adr/0009-student-self-registration.md`.
- **Teachers and plans (after Phase 6):**
  - Owners invite teachers from the **Teachers** page. Teachers can do everything except settings, data export and managing teachers.
  - Owners can turn a teacher's access off and on again. Each class's page lets you choose its teachers.
  - Platform admins set each portal's plan by hand until payments exist. Nothing is limited by plan yet.
  - The rules are in `docs/adr/0010-teachers-and-plans.md`.

## Stack

Next.js 16 (App Router, TypeScript), React 19, Tailwind CSS 4, PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`),
Auth.js v5 (database sessions), Zod 4, Vitest.

## Run it locally (Windows, macOS or Linux)

You need **Node.js 22.12+** (22 LTS) and **Docker Desktop**. Alternatively, install PostgreSQL 16 yourself and create the
`tuition` and `tuition_test` databases.

```bash
cp .env.example .env              # Windows PowerShell: Copy-Item .env.example .env
#   then put a random AUTH_SECRET in .env:  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
npm install                       # also generates the Prisma client
npm run db:up                     # start Postgres in Docker
npm run db:migrate                # apply migrations
npm run db:seed                   # optional demo portal
npm run dev                       # http://localhost:3000
```

**Signing in without Google:** use "Email me a sign-in link". While `EMAIL_SERVER` is empty, the link is printed in the
terminal that's running `npm run dev`. Open it and you're signed in.

**Google sign-in:**
1. In Google Cloud Console, create an OAuth client ID of type *Web application*.
2. Add `http://localhost:3000/api/auth/callback/google` as an authorised redirect URI.
3. Put the client ID and secret in `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.

**Platform admin:** sign in with an email listed in `PLATFORM_ADMIN_EMAILS` (it defaults to `alihaiderakib@gmail.com`). A *Platform admin* link
then appears in the header. Removing an email from the list takes away admin access straight away, even if they're signed in.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` · `npm run typecheck` | ESLint · route types + `tsc` |
| `npm test` | Unit + integration tests (needs `TEST_DATABASE_URL`; applies migrations to it first) |
| `npm run build && npm run test:e2e` | Browser end-to-end tests against a production build (needs `E2E_DATABASE_URL`; first run `npx playwright install chromium`) |
| `npm run backup` | Database backup (see `docs/runbooks/backup-restore.md`) |
| `npm run load-test` | Load test against a running server (see `docs/load-test.md`) |
| `npm run db:migrate` | Create/apply migrations in development (`prisma migrate dev`) |
| `npm run db:deploy` | Apply migrations in CI/production |
| `npm run db:studio` | Browse the database |

## Project layout

```text
prisma/                  schema.prisma, migrations/, seed.ts
src/app/                 routes
  (auth)/signin          sign-in + "check your email"
  onboarding/            portal creation wizard
  portals/               "my portals" switcher
  invite/[token]         accept a student invitation
  join/[slug]            ask to join a portal as a student (public, needs sign-in)
  p/[slug]/              tenant area (layout enforces membership)
    students/ classes/ subjects/ attendance/ exams/ results/ notifications/ profile/ settings/
    students/requests/   approve or reject join requests
    teachers/            invite teachers, turn their access off or on (owner only)
  admin/                 platform administration
  api/auth/[...nextauth] Auth.js
src/lib/auth/            Auth.js config (index.ts) and server guards (guards.ts)
src/lib/validation/      Zod schemas
src/server/services/     business logic; every function takes a trusted context
tests/                   unit/ and integration/ (real Postgres)
docs/adr/                architecture decision records
```

## Tenant isolation rules (read before adding features)

1. Every tenant-owned table has `tenantId`. Every query on it filters by `ctx.tenant.id`. Join tables (enrolments, class
   subjects, class teachers) use composite `(id, tenantId)` foreign keys. That way the database itself refuses to link
   records from two different portals.
2. Only `requireTenant(slug)` / `resolveTenantAccess()` build a `TenantContext`. They build it from the session user plus an
   **ACTIVE membership**. Never take a tenant id from the browser.
3. Services check roles with `assertRole(ctx, ...)`. Pages and actions call the guards again. Hiding a button isn't authorization.
4. Write an audit entry inside the same transaction as the change it records.
5. Every new feature adds a cross-tenant test to `tests/integration/`.

## Next phases

- After launch: online payments (choose a provider), file uploads for logos, parent/guardian accounts, and SMS notifications.
- Not decided yet: what each plan allows (open decision 9), and whether teachers should see only their own classes.

See §12 of the initiation document.

## Repository

Create a **private** GitHub repo under your personal account, e.g. `tuition-management-platform`:

```bash
git init -b main
git add . && git commit -m "Phase 1: secure multi-tenant foundation"
gh repo create tuition-management-platform --private --source . --push   # or create it on github.com and push
```

Then turn on branch protection for `main`, and require the **CI** check (`.github/workflows/ci.yml`) to pass before merging.
