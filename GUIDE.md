# Running the private review desk

The public dashboard is a reproducible historical study. This separate setup adds a local database, a password-protected analyst view and a scheduled job. The browser and private dashboard use the same model. Personal notes stay out of the public repository.

## Start on a laptop

Install Docker Desktop with Compose and Node 22 or later. Extract the repository and open a terminal in its root.

```sh
node setup.js
docker compose up -d --build
docker compose ps
```

The setup command creates four random credentials in a local .env file and refuses to overwrite it. Do not share this file. Keep a secure backup with the volumes. If the file already exists, skip setup. Use localhost only. The private app uses HTTP Basic authentication without TLS for local development.

1. Open http://localhost:8080, sign in as **analyst**, and use the REVIEW_KEY value from .env as the password.
2. Open http://localhost:5678 and create the local n8n owner account. Select Create workflow, then Import from File and choose **banksense.n8n.json**.
3. Open **Refresh and investigate**. Create a Header Auth credential. Set Name to **Authorization** and Value to **Bearer** followed by one space and the JOB_KEY value from .env. Select that credential. Leave the request URL as http://app:8080/jobs/refresh inside Compose.
4. Execute the workflow manually. The final node should show the last date, volume, alert count, batch status and up to three prioritised checks. Reload the private dashboard to see the latest committed batch. Run the same job again to check duplicate handling. CFPB revisions can legitimately create a new run.
5. Publish the workflow to enable the 08:00 Asia/Kolkata schedule. The machine and containers must be running. Check Executions for failed downloads. The schedule is initially off. The workflow sends no external messages by default.

The rolling window is 84 days ending 30 days before the refresh date, to reduce incomplete publication. Data can still be revised. Failed refreshes leave the previous batch available. The private cutoff is locked at 2.5. For a local dry run use BS_REPLAY=1 in the app environment. Remove it to resume downloads. Stop with `docker compose down`. Named volumes persist.

## Review trail

Each save appends a version. A stale edit returns HTTP 409. Reload before reapplying it. The review key is the combination of company and receipt date. A closed review carries forward across overlapping windows even if evidence changes. Check revised counts before leaving an older case closed. The shared analyst login does not establish individual accountability. This setup is for aggregate public data, not personal bank records.

Use `docker compose exec db psql -U banksense -d banksense` to run the query below. It returns the most recent batch for a BI export without notes.

```sql
SELECT received_on, company, observed, round(predicted, 2) AS expected,
       leading_issue, status, version
FROM bs_queue
WHERE run_id = (SELECT id FROM bs_runs ORDER BY through_date DESC, created_at DESC LIMIT 1)
ORDER BY observed - predicted DESC;
```

## Verification

Use `npm ci` and `npm test`. For database tests set DATABASE_URL to a separate empty database named banksense_test, then run `npm run integration`. This writes test reviews. The test checks duplicate ingestion, separate reviewer and job permissions, stale concurrent writes and escaped note rendering. Do not use your review database.

Before a shared rollout, add TLS, configure named identities, and establish backups, retention rules, failure notification and validation against analyst-labelled incidents. No private service is enabled by opening the public link.

## Did the scheduled job run?

Open **Refresh history** in the private dashboard after reloading, or use the authenticated GET /operations endpoint. The latest 30 attempts show UTC timestamps and results. A new batch and an unchanged download both count as successful downloads. Offline replays never advance the last successful download time. A request still running after five minutes is shown as overdue.

If the panel says **Check schedule**, no successful download was recorded within 26 hours. Check the n8n workflow activation, host uptime, credentials and execution history. A successful API call alone cannot prove a workflow is scheduled. Attempts that fail before reaching the service, including invalid credentials, do not appear in the ledger.

Run `python -m unittest test_refresh` to check import validation, `npm test` for model and analyst checks, and `node validate.js --check` to reproduce the four historical evaluations. The integration test deliberately simulates one feed failure to check that the last successful download timestamp is preserved.

## Named reviewers and notifications

For a local team, set REVIEW_USERS in the private .env file to a single-quoted JSON array. Each entry needs name, role and key. Generate a different key for each user with the command below. Use at least 24 random characters per key. Keep REVIEW_KEY configured for startup. When REVIEW_USERS is set, the list replaces the default login.

```sh
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

```dotenv
REVIEW_USERS='[{"name":"maya","role":"analyst","key":"REPLACE_ME"},{"name":"dev","role":"viewer","key":"REPLACE_ME"}]'
```

Replace both placeholders before starting the service. Run `docker compose up -d --build app` after configuration changes. Viewers can read and export reviews, including notes. Only analysts can save. The database records the authenticated reviewer on each new version. The queue exposes reviewer, outcome and review_text. The legacy note column contains the first 600 characters. Use review_text for the full note, up to 10,000 characters.

To opt into aggregate notifications, set ALERT_WEBHOOK to an approved private HTTPS endpoint accepting a JSON text field. Leave it unset to disable. A new refresh with flags sends the period end, volume and number of flags. Replays of an existing batch skip delivery. Delivery errors appear in the job response and n8n brief. Failed deliveries are not automatically resent. Never commit webhook addresses or credentials. Reimport the updated workflow and bind the Header Auth credential before publishing. Disable the older schedule to avoid duplicate runs. The HTTP step attempts a failed request up to three times with five seconds between attempts.
