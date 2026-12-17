# Which version am I looking at?

[Dashboard](https://mihir0804.github.io/BankSense-AI/BankSense.html?v=5) · [Daily cloud reports](https://github.com/mihir0804/BankSense-AI/actions/workflows/complaints.yml) · [Private review desk](GUIDE.md)

## Investigate one exception

Open the overview and select a period. The featured case ranks companies by excess complaints. The review queue ranks by the size of that excess relative to expected volume. A smaller company can therefore rank higher in the queue. The two rankings answer different operational questions.

Choose Inspect, compare the issue counts, then enter a non-sensitive note. Switching cases retains drafts in memory until the page reloads. Save before changing periods. Browser saves are local to each period. Select an orange point to inspect the highest scoring alert on that date. Company filtering applies to the chart, queue and company-specific questions. Portfolio totals and model comparisons cover the whole selected period.

## Source reconciliation on 17 December 2026

| View | Dates inclusive | Complaints | Flags |
| --- | --- | ---: | ---: |
| Reproducible case study | 24 August to 15 November 2026 | 25,956 | 9 |
| Private n8n run reproduced in the public selector | 26 August to 17 November 2026 | 26,111 | 9 |

These periods overlap. Never add the counts. The second file is a dated export from PostgreSQL, not a continuous database connection. The standalone offline file contains only the original case study. The public selector loads the second file from the same site.

Re-downloading the frozen study dates returned 25,998 records, 42 more than in the original extract. The three earlier 84-day windows matched their saved aggregates exactly. The [CFPB database](https://www.consumerfinance.gov/data-research/consumer-complaints/) changes as complaints are published. The original snapshots remain fixed for repeatable testing. These are US complaints, not verified incidents or company failure rates.

## Cloud execution

The GitHub Actions workflow is scheduled for 02:30 UTC (08:00 IST). It also supports Run workflow. It validates source parsing, the analyst, historical results and a temporary PostgreSQL service. It then retrieves a rolling window ending 30 days earlier, computes a new brief and uploads a report artifact for 14 days. Open a completed run to read the summary. The public site stays fixed. The workflow cannot edit the repository or retain private reviews.

The [first observed run](https://github.com/mihir0804/BankSense-AI/actions/runs/50053116551) was triggered by the workflow commit. All steps succeeded. This is distinct from observing a scheduled invocation. Check the event and outcome in Actions.

## Private execution

The local n8n workflow uses a separate credential and calls the Node service, which runs Python ingestion, the forecasting model and a PostgreSQL transaction. A manual CLI execution returned 26,111 complaints and nine flags. The private browser displayed the resulting data and retained a saved review after reload. The test used local services and temporary credentials. The Docker Compose stack has not been tested as a unit. Continuous private review needs a persistent host, data volumes and activation of the imported n8n workflow. Do not enter real customer details.

Before using results operationally, collect incident labels, measure false positives, check publication lag, document review ownership and agree escalation thresholds with the operations team.
