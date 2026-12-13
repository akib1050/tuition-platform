# Deploying TuitionHub

Two supported paths. Both use the same code. Pick one.

| | **A. Vercel + managed Postgres** (recommended to start) | **B. Docker on a server** |
|---|---|---|
| Ops effort | Lowest: autoscaling, TLS and CDN are built in | You run the server, TLS proxy and updates |
| Database | Neon / Supabase / any managed Postgres 16 | Managed Postgres (recommended) or the bundled `db` service |
| Region | Choose **Singapore (sin1)** for app *and* DB. It's closest to Bangladesh | Any |

## 1. Prerequisites (both paths)

1. **Database:** Postgres 16 with automated daily backups and point-in-time recovery turned on.
   - Create two databases: `production` and `staging`.
   - Use the provider's pooled connection string for the app.
2. **Email:** an SMTP provider for sign-in links, invitations and notifications, for example Amazon SES, Resend, Brevo or Postmark.
   - Verify your sending domain (SPF, DKIM, DMARC).
   - Without this, nobody can sign in by email in production, and the app refuses to start.
3. **Google sign-in:** in Google Cloud Console → Credentials → OAuth client (Web), add these redirect URIs:
   - `https://YOUR-DOMAIN/api/auth/callback/google`
   - the staging equivalent

   Publish the OAuth consent screen.
4. **Domain:** for example `app.yourbrand.com`.

## 2. Environment variables

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | ✅ | Pooled Postgres URL |
| `AUTH_SECRET` | ✅ | `npx auth secret`, at least 32 characters. Use a different value per environment |
| `AUTH_URL` | ✅ | Public `https://` URL |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | recommended | Both or neither |
| `EMAIL_SERVER` / `EMAIL_FROM` | ✅ | `smtp://user:pass@host:587`, and `TuitionHub <no-reply@yourbrand.com>` |
| `PLATFORM_ADMIN_EMAILS` | ✅ | Comma-separated. These people get the platform admin page |
| `SUPPORT_EMAIL` | recommended | Shown on the Support, Terms and Privacy pages |
| `LOG_LEVEL` | optional | `info` by default |
| `APP_VERSION` | optional | Shown by `/api/health`, for example the git SHA |

**Never set `E2E`** in a real deployment. It turns off the production config checks for the test runner.

The server checks this configuration at boot. If something is wrong, it logs exactly what's missing and refuses requests.

## 3A. Vercel

1. Import the GitHub repo into Vercel. Framework preset: Next.js. Build command: `npm run build`.
2. Add the variables above for **Production** and **Preview**. Point Preview at the staging database.
3. Apply migrations **before** each production deploy. Add a deploy step in CI (or run it from your machine) against the production URL:
   `DATABASE_URL=<prod> npx prisma migrate deploy`
4. Add the custom domain. Vercel issues the TLS certificate.

## 3B. Docker

```bash
cp .env.example .env.production   # fill in real values (and POSTGRES_PASSWORD if you use the bundled db)
docker compose -f docker-compose.prod.yml --env-file .env.production build
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate
docker compose -f docker-compose.prod.yml --env-file .env.production up -d app
```

- Put Caddy, Nginx or a cloud load balancer in front for TLS, and forward `X-Forwarded-For` and `X-Forwarded-Proto`.
- The image runs as a non-root user and has a `HEALTHCHECK` on `/api/health`.
- **Sizing:** one Node process served about 30 dashboard requests per second on 2 vCPUs in our load test (`docs/load-test.md`). Run at least 2 replicas for availability.

## 4. After the first deploy

1. Sign in with an address listed in `PLATFORM_ADMIN_EMAILS`. The **Platform admin** link appears in the header.
2. Create a test portal, invite a test student, take a short exam and publish the result. That checks email end to end.
3. **Uptime monitoring:** point UptimeRobot, Better Stack or similar at `https://YOUR-DOMAIN/api/health`. It returns 503 if the database is down.
4. **Logs:** the app writes one JSON line per event. Send them to your log platform (Vercel log drains, Docker logging driver).
   Server errors are logged as `"msg":"Request failed"`, with a `digest` that matches the reference users see on error pages.
5. **Error tracking (optional):** forward errors from `onRequestError` in `src/instrumentation.ts` to Sentry or similar.
6. **Backups:** confirm the provider's PITR is on. Schedule `scripts/backup.sh` daily to separate storage, and run the restore drill
   (`docs/runbooks/backup-restore.md`) before launch, then monthly.

## 5. Releasing changes

The CI workflow runs lint, typecheck, migration-drift check, unit + integration tests, build, end-to-end tests and a production dependency audit
on every pull request. Protect `main` so it requires CI.

For each release:
1. Merge.
2. Run `prisma migrate deploy` on staging, then check staging.
3. Run `prisma migrate deploy` on production, then deploy.

Migrations are additive by default. Write a down-plan for anything destructive.
