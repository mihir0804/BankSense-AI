# From a complaint spike to an investigation

**Operations question** — A reviewer has limited time. Which company-day deserves a closer look, which category changed, and what evidence would justify escalation?

## A 60-second walkthrough

1. Open the [public dashboard](https://mihir0804.github.io/BankSense-AI/BankSense.html?v=5). The public data ends on 15 November 2026. This date is fixed so every reviewer can repeat the analysis.
2. Ask **Why was Synchrony flagged?** On 6 November, the company received 59 complaints. Ridge regression estimated 33.8. Fees or interest rose to 17 complaints against 6.5 on an average of the four earlier Fridays.
3. Ask **What should I check next?** The analyst retains the selected case. Check the billing calendar and recent fee changes. The category increase alone cannot establish the cause.
4. Filter the chart to Synchrony Financial. Find the review card, record a non-sensitive investigation note and export the queue. Public reviews are browser-local.
5. Ask **Which model was best?** The equal blend of weekday and ridge forecasts had the smallest error in this window. Test the exception ranking separately using reviewer outcomes.

## Results and trade-offs

| Measure | Result |
| --- | ---: |
| Source complaints | 25,956 |
| Companies in the source | 280 |
| Companies meeting the history threshold | 17 |
| Company-days scored | 476 |
| Company-days sent to review | 9 |
| Mean absolute error, equal blend | 3.44 |
| Mean absolute error, previous week | 4.33 |
| Mean absolute error, four-week weekday average | 3.46 |
| Mean absolute error, ridge regression | 3.52 |

The nine alerts are candidates for investigation. Measuring precision requires reviewers to label confirmed incidents. Measuring time saved requires a timed comparison against the existing process. The data covers published US complaints and cannot establish a bank's overall service quality.

## What runs where

| Component | Responsibility |
| --- | --- |
| Python | Fetch CFPB CSV, validate dates and complaint IDs, aggregate public counts |
| JavaScript | Fit rolling forecasts, rank positive deviations and calculate issue contributions |
| Local text classifier | Select a calculation and carry the last alert into follow-up questions |
| Node and PostgreSQL | Save batches and versioned analyst reviews, reject stale edits |
| n8n | Trigger a refresh and prepare a ranked brief for a human reviewer |

## Validation

The browser test covered a saved review, page reload and both CSV exports. Model checks included changing the last day's actual counts and confirming that no prediction changed. The database test sent simultaneous reviews with the same version and verified one success and one conflict. A manual n8n execution with the bundled snapshot returned nine exceptions and correctly identified the repeated batch.

The database and n8n were exercised locally with temporary credentials. The [private setup guide](GUIDE.md) describes how to run them independently of the public demo.

A second n8n execution fetched a rolling window through 17 November 2026. The final brief reported 26,062 complaints and nine exceptions. This separate test leaves the public demonstration data unchanged. The workflow uses standard HTTP and field-mapping nodes. Python ingestion runs in the application service.
