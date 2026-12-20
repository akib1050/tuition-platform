# Launch checklist

## Built and tested in the codebase ✅
- [x] Isolation between portals, enforced in services, database foreign keys and tests (Phases 1–5)
- [x] Config validated at boot; health endpoint; structured logs; error pages with reference codes
- [x] Rate limits on abuse-prone actions; strict security headers; account deactivation; sign out everywhere
- [x] Owner data export; operator deletion script
- [x] Backup, restore and verify scripts; restore drill passed on dev data
- [x] Docker image; Vercel and Docker deployment guide
- [x] Draft Terms, Privacy and Support pages; branded portal sign-in; brand theming
- [x] Platform admin: usage, portal detail, security events, account lookup; admin rights follow `PLATFORM_ADMIN_EMAILS` on every request
- [x] Student sign-up with teacher approval (off by default per portal; ADR 0009)
- [x] Several teachers per portal: invite, turn access off/on, assign to classes; plans set by hand in the admin area (ADR 0010)
- [x] CI: lint, typecheck, migration drift, unit + integration, build, end-to-end, dependency audit
- [x] Load test run; capacity guidance written

## Needs you (accounts, decisions, people) ⏳
- [x] Run locally once (`npm install`, `npm run db:migrate`) to confirm the hand-written migrations match Prisma (CI checks this too). Done 2026-12-14: no drift, 143/143 tests pass
- [ ] Apply the `student_join_requests` migration to every hosted database (staging, production, the Neon database in `.env`) **before**
      deploying code that includes it: `DATABASE_URL=<that database> npx prisma migrate deploy`
- [ ] Create the GitHub repo (private) and turn on branch protection that requires CI
- [ ] Choose hosting: Vercel or Docker, plus a managed Postgres in Singapore. Create staging and production
- [ ] Email provider: verify the domain (SPF/DKIM/DMARC) and set `EMAIL_SERVER` and `EMAIL_FROM`
- [ ] Google OAuth: production client, redirect URIs, published consent screen
- [ ] Lawyer review of Terms and Privacy (Bangladesh, plus any other launch countries); set `SUPPORT_EMAIL`
- [ ] Uptime monitor on `/api/health`; log drain; optional error tracker
- [ ] Turn on provider PITR; schedule daily `scripts/backup.sh` to off-site storage; run the restore drill on staging
- [ ] Load test on staging hardware before the first big exam
- [ ] Payments: choose the provider and pricing (not built yet). Until then, set each portal's plan by hand in the admin area
- [ ] Decide what each plan allows (open decision 9). Nothing is limited by plan yet
- [ ] Product name, logo and domain (the "TuitionHub" working title is a placeholder)
