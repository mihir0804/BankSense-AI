# BankSense AI | Credit card complaint monitoring

[Open live demo](https://mihir0804.github.io/BankSense-AI/BankSense.html?v=5) · [Read the case study](CASE-STUDY.md) · [Run the private workflow](GUIDE.md)
[Performance tests, AI governance and pilot checklist](PILOT.md) · [Power BI query](Management.pq) · [Management dataset](management.csv)

**Historical evaluation** · [93,333 complaints across four periods](validation/README.md) · 1,932 company-day forecasts · 45 review flags. The public demo shows the final period.


**Problem statement** — Which companies experienced unexpected jumps in complaints, and which issues should an analyst investigate first?

**Decision supported** — Prioritise a small review queue, inspect supporting counts, and document the next action. The software never contacts a company, changes accounts or makes credit decisions.

![BankSense dashboard showing observed volume and the investigation queue](Dashboard.png)

## See the workflow in action

[How to interpret the two periods](RUNBOOK.md) · [Daily report runs](https://github.com/mihir0804/BankSense-AI/actions/workflows/complaints.yml)

The public dashboard compares a frozen case study with a separately processed n8n batch. The daily cloud job generates a new downloadable report. The private service keeps analyst decisions in PostgreSQL.

## What the analysis found

On 6 November 2026, Synchrony Financial recorded 59 complaints against a forecast of 33.8. Fees or interest showed the largest increase relative to the prior four Fridays. An analyst could check billing changes and statement cycles before deciding whether to escalate.

The dashboard ranks four forecasting methods by mean absolute error over the last 28 days and uses the winner for the following day. The review queue still uses ridge residuals so historical flags remain comparable.

## Bring your own counts

Under **Complaint activity**, expand **Import data & manage reviews**. Download the sample, or export an Excel worksheet as UTF-8 CSV. Use four columns in order, date (YYYY-MM-DD), company, issue and count. Each row represents one positive integer aggregate for a US credit card complaint category. Exclude names of customers, card numbers, complaint narratives and other personal details.

Supply 84 consecutive days with at least one row per day. Each day, company and issue combination must be unique. A missing combination is treated as zero. At least two companies need 84 complaints each in the first 28 days. Browser safeguards allow 8 MB, 50,000 rows and 500 companies. Keep each record on one line. The importer checks structure and totals but cannot verify your source.

The imported file stays local. Reopen the same CSV after a reload. Save drafts before changing datasets. Use **Back up reviews** and **Restore reviews** to move decisions between browsers. Restore fills missing entries for the same dataset and preserves existing reviews. Backup files contain unencrypted notes.

When closing a case, choose Confirmed, Dismissed or Unclassified. The model panel reports confirmation among labeled closed alerts at the current cutoff. This can be biased by selective review. Neither incident recall nor true causes can be inferred.

## Try the analyst

Ask **Weekly trend**, **Top issues**, **Busiest day**, **Compare Citi versus Synchrony** or **Complaints 2026-11-01 to 2026-11-06**. Dates refer to the loaded sample. These calculations run locally.

Ask **Why was Synchrony flagged?** and then **What should I check next?** In the included snapshot, fee or interest complaints rose to 17 from an average of 6.5 over the four preceding Fridays. The suggested follow-up is to check statement cycles and fee changes. Ask **Which model was best?** to compare the four forecasts.

A browser-based multinomial Naive Bayes classifier trained on short example questions selects one of seven calculations. It supports volume, alerts, issue drivers, next steps, forecasts, model comparison and source coverage. Follow-ups about reasons and actions reuse the last selected alert. Company-specific answers use the selected company unless another is named. Portfolio totals and forecast comparisons cover the full sample. It can misclassify unfamiliar phrasing. Check the company and date in the answer. There is no external language model or paid API.

## Private automation

[Set up PostgreSQL and n8n](GUIDE.md) to refresh the public data, route flagged company-days to a review queue and keep a versioned decision history. The included n8n workflow produces an operations brief. The public site uses browser storage and has no access to this private database.

## Run locally

1. Download the repository ZIP and extract it. Open BankSense.html in a desktop browser. No installation, account or API key is needed for the bundled data.
2. Select a company or click a case in the review queue. Inspect actual counts, the ridge prediction and the historical comparison by issue.
3. Choose Investigating or Closed, enter a non-sensitive note and save. Closing requires a reason. Save before switching cases. Export queue includes all alerts at the selected cutoff regardless of filters. Export regularly because file-based browser storage can be cleared or unavailable.
4. Under Model performance, download daily estimates for Power BI. Use date as the date field and company as a slicer. Plot daily sums of received, ridge and weekday_mean. The day after the snapshot is a retrospective forecast, not today.
5. Run analysis refits the model on the embedded snapshot. To change data use the separate refresh instructions.

## Refresh and unattended batch mode

The online fetch needs Python 3.10+ with no third-party packages. Windows users with Python on PATH can run Update.cmd. The optional batch agent uses Node.js 22+ with no npm dependencies. In the extracted folder run

    python refresh.py
    node agent.js

The refresh downloads 84 days ending 30 days ago to allow publication time. It rebuilds the local HTML. Reload the tab. For a dated replay use python refresh.py 2026-11-15. Source revisions may change counts. For offline rebuilding use python refresh.py --offline. Preserve the original ZIP for comparison. A download error stops refresh. The prior HTML remains available.

For unattended use, schedule the two commands in sequence in the extracted folder, running the second only after success. The optional n8n workflow is a separate path for the private service. The batch agent ranks alerts, identifies growing issues, selects a recommended check by rules and creates brief.md and tasks.json under runs. Duplicate input and code produce the same run ID and skip rewriting. Overlapping windows can contain the same alert. Use the date and company ID field to reconcile them. Browser review notes stay separate from batch outputs. The optional private webhook is disabled by default.

## Data and method

The [US CFPB public database](https://www.consumerfinance.gov/data-research/consumer-complaints/) covers published complaints, not all customers. Company size, publication lag and reporting behaviour affect counts. Companies include credit bureaus. The source URL and retrieval date are in snapshot.json. The importer validates unique complaint IDs, dates and product before grouping by receipt day, company and issue. Only aggregates are retained.

The supplied 24 August through 15 November 2026 snapshot contains 25,956 complaints across 280 companies. An initial 28-day threshold of 84 complaints identifies 17 companies. The next 28 days supply initial training examples. The last 28 days test 476 company-day predictions. Each day a pooled ridge regression with penalty 10 and unpenalised intercept refits on earlier observations. Inputs use lags 1, 2 and 7, trailing 7 and 28 day means, the mean of four matching weekdays and weekday indicators. Negative predictions are clipped at zero.

Review when observed minus predicted is at least five and that excess divided by the square root of max(1, predicted) is at least 2.5. Nine records qualify in the bundled run. Issue contributions are descriptive comparisons against four prior matching weekdays, not causal explanations. This prioritisation score is a heuristic and has no calibrated probability interpretation.

Ridge mean absolute error was 3.52 complaints per company-day compared with 3.46 for the matching weekday average and 4.33 for the previous week. The equal blend scored 3.44 in this window. Evaluate multiple windows and obtain analyst labels before measuring alert precision or claiming operational savings. The replay uses the current snapshot, not historical publication vintages. No real-time bank feed, hosted identity service or production approval is included.

## Verification

Run node test.js for data checks, finite predictions, alert consistency and time ordering. The included runs folder contains real output. Running node agent.js with unchanged inputs reports Already processed. Review engine.js for model and recommendation logic, template.html for dashboard behaviour, and refresh.py for source ingestion.

## Photography

The photos illustrate the review process. They do not identify complainants or depict events from the dataset.

[Financial district](https://www.pexels.com/photo/high-rise-buildings-2132660/) · [Card payment](https://www.pexels.com/photo/a-person-using-her-laptop-while-holding-a-credit-card-7191163/) · [Reviewing a chart](https://www.pexels.com/photo/woman-in-a-beige-jacket-analyzing-the-graph-on-her-laptop-7173026/) · [Discussing a report](https://www.pexels.com/photo/an-agent-showing-documents-to-his-client-7821671/) · [Pexels license](https://www.pexels.com/license/)
