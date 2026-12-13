# Runbook: backups and restore

## What's backed up

| Layer | How | Retention |
|---|---|---|
| Provider PITR (primary) | Managed Postgres continuous backups | ≥ 7 days (set this in the provider) |
| Daily logical dump (independent copy) | `scripts/backup.sh` → off-site storage (S3/R2/GCS) | 35 days |

The logical dump covers every table, including the audit log. Uploaded logos are external URLs and aren't stored by the app.

## Daily backup

```bash
DATABASE_URL=postgres://... scripts/backup.sh /var/backups/tuitionhub
# then upload the newest .dump to off-site storage; delete dumps older than 35 days
```

## Restore drill (before launch, then monthly)

Restore into a **fresh, empty** database and compare row counts with the source:

```bash
createdb restore_check     # or create it in your provider
SOURCE_URL=postgres://.../production SCRATCH_URL=postgres://.../restore_check scripts/verify-restore.sh
```

Record the outcome:

| Date | Who | Source | Result |
|---|---|---|---|
| 2026-12-13 | Claude (dev environment) | local demo data, 26 tables | ✅ all 26 tables matched |

## Real recovery

1. **Stop writes.** Scale the app to 0, or suspend the affected portal from the platform admin page.
2. **Prefer the provider's PITR:** restore to a new branch or instance at a time just before the incident.
3. Otherwise, restore the latest dump into a **new** database: `scripts/restore.sh <file.dump> <new-db-url>`.
4. Point `DATABASE_URL` at the restored database, run `npx prisma migrate deploy` (no-op if up to date), check `/api/health`, then bring the app back.
5. Tell affected portal owners what was lost: any changes between the recovery point and the incident.

## Deleting a portal (owner request)

1. Verify the request comes from the owner's email address.
2. Run `npx tsx scripts/delete-tenant.ts <slug>` to see what will be deleted (dry run).
3. Run `npx tsx scripts/delete-tenant.ts <slug> --confirm`. All of the portal's rows are deleted by cascade, and a `tenant.deleted` entry is written to the audit log.
4. Backups age out within 35 days. The privacy policy says the same.
