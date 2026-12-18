# Complaint monitoring pilot | 18 December 2026

Operations teams need to prioritise unexpected increases across companies. The queue flags company-days for human investigation. The forecast never approves credit, identifies fraud or initiates contact.

## Management reporting

In Power BI Desktop create a blank query named Management. Paste [the M query](Management.pq) into Advanced Editor and use anonymous access for the public CSV. Apply changes and add the [DAX measures](Management.dax) one at a time. Format Flagged share as a percentage and MAEs to three decimals. Add cards for complaints, review flags and flagged share. Chart Complaints and Forecast units by Date, then add a matrix by Company and LeadingIssue filtered to Flag = 1. Use date and company slicers. Forecast units are historical blend estimates. LeadingIssue is populated only for flagged days.

Check the unfiltered public snapshot against 476 rows, 8,119 complaints, 9 flags and 3.438 blend MAE. This covers 17 monitored companies in the final 28 days. The 25,956 headline includes all 84 days and all companies. Never sum overlapping windows. No review text or customer identifiers are exported.

Run `node management.js snapshot.json` to rebuild the CSV. To use a new export, replace Web.Contents in the M query with File.Contents pointing to the extracted CSV. Refresh in Desktop. The public URL remains fixed for reproducibility. Desktop rendering and Power BI Service refresh await operator validation.

## Performance evidence

Linux x86-64, Python 3.12.16, Node 24.24.0, disposable loopback PostgreSQL and same-host clients. Run `python scale.py` to generate and ingest one million synthetic CSV records through the Python importer. The measured pass took 2.201 seconds to validate and group into 42,000 aggregates. Peak process RSS was 124,664 KiB. Generation, download, model fitting and database writes were excluded.

Run `node integration.js` then `node load.js` with DATABASE_URL on a fresh 127.0.0.1 database called banksense_test. The script creates test credentials in memory. Each client makes sequential authenticated requests and consumes each response. All 3,150 reads per pass succeeded. The second pass shared in-flight status queries. Values include client queuing and connection setup.

| Route | Clients | Requests | Initial p95 ms | Second p95 ms | Second requests/s |
|---|---:|---:|---:|---:|---:|
| /operations | 10 | 100 | 27 | 59 | 691 |
| /operations | 100 | 1,000 | 157 | 172 | 2,623 |
| /operations | 500 | 2,000 | 594 | 569 | 2,751 |
| / | 10 | 50 | 514 | 409 | 39 |

The 500-client status test missed the 500 ms target in both runs. The short runs cannot establish capacity, a consistent speedup or 24-hour reliability. Repeat with separate load generators, realistic reads and writes, network latency and monitored database saturation before setting a service objective.

## Simulation and partner pilot

Run `node pilot.js`. A synthetic fee discrepancy added 100 complaints to Capital One on the last evaluation day. The observed count rose from 31 to 131. The precomputed forecast stayed at 33.87 and the injected issue ranked first. The script verifies the original queue remains unchanged. This is a controlled scenario, not an allegation or evidence of a real incident.

A bank sponsor must authorise a shadow pilot before use with its data. Start with approved aggregates in a restricted environment. Freeze the score threshold before evaluation. Compare against existing triage over four weeks. Have reviewers independently classify all alerts and a random sample of unflagged days. Reconcile disagreements, record missing labels and compare time to triage, confirmed share, missed events and queue size by company. Stop on disclosure, stale data, unexplained shifts or excessive workload. Keep existing processes in control until formal sign-off.

## Independent verification checklist

No external reviewer has signed off. Record reviewer, date, commit, result and evidence for each check. Use [OWASP ASVS](https://owasp.org/projects/asvs/) for a broader control assessment.

- [ ] Reproduce source totals, model cutoffs and leakage tests with npm test and node validate.js --check.
- [ ] Reproduce access denial, script nonce rotation, cross-origin rejection, review version conflicts and failed-refresh recovery with npm run integration in a test database.
- [ ] Check that named reviewers can save, viewers cannot, and staff access is removed when they leave. Verify separation of job and reviewer secrets.
- [ ] Verify TLS, MFA, login throttling, network isolation, secret rotation and encrypted backups on the actual host. Restore to an isolated instance and verify review history.
- [ ] Confirm no sensitive notes in reports, notifications or logs. Agree retention and deletion procedures. Validate changes to labels when overlapping batches revise the evidence.
- [ ] Require documented analyst review before escalation. Record model owner, validation date and rollback version. Compare forecast errors and flag rates with prior batches before rollout.
- [ ] Verify failure alerts, recovery and uptime over 24 hours, then repeat representative load tests. Require independent security review and partner approval before production.

## Persistent private host

Use a dedicated private VM with Docker Compose and persistent encrypted storage. Apply GUIDE.md with the additional override below. Keep the loopback bindings. Require an authenticated private network with MFA and an HTTPS reverse proxy forwarding the approved hostname to 127.0.0.1 port 8080. Set PUBLIC_ORIGIN to the exact HTTPS origin. Keep the n8n editor behind a separate private tunnel. Use named accounts and rotate generated secrets before rollout.

    docker compose -f compose.yaml -f persistent.yaml up -d --build

Publish the imported schedule only after manually checking the service credentials. Restart the VM and verify all three services recover. Check /operations for successful downloads and monitor the 26-hour stale indicator externally. For rollback, restore the tested image and matching backup. Persistent hosting needs an operator-controlled host. The public site has no database access.
