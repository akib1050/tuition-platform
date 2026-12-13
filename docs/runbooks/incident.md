# Runbook: incidents

1. **Confirm.** Check `/api/health`: `database: error` means a database or connection problem. Check the provider's status page.
2. **Find the errors.** Search the logs for `"level":"error"`. A user's "Reference" code is the `digest` field.
3. **Contain.**
   - Bad deploy: roll back to the previous deployment (Vercel: *Promote* the previous build; Docker: run the previous image tag).
   - Abuse from one account: platform admin → *Find an account* → **Deactivate & sign out**.
   - Problem in one portal: platform admin → **Suspend** the portal.
   - Leaked secret: rotate `AUTH_SECRET`. This signs everyone out. Also rotate any SMTP or Google credentials that leaked.
4. **Data issue:** follow `backup-restore.md`.
5. **Communicate:** email affected portal owners. Write a short post-mortem (what happened, impact, fix, prevention).

Personal-data breach: assess within 24 hours whether notification to authorities or users is legally required in the affected countries.
