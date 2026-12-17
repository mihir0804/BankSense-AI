# How reliable is the daily forecast?

The operational question is whether an analyst should rely on ridge regression or a simple historical average to estimate daily complaint counts. Four non-overlapping 84-day samples cover 15 December 2025 through 15 November 2026. Together they contain 93,333 published US credit card complaints.

| Period ending | Complaints | Scored company-days | Alerts | Ridge MAE | Four-week weekday MAE | Prior week MAE | Blend MAE |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 8 Mar 2026 | 23,209 | 476 | 12 | 3.124 | 3.595 | 3.813 | 3.242 |
| 31 May 2026 | 22,500 | 532 | 12 | 3.132 | 3.150 | 3.583 | 3.119 |
| 23 Aug 2026 | 21,668 | 448 | 12 | 3.359 | 3.388 | 3.987 | 3.325 |
| 15 Nov 2026 | 25,956 | 476 | 9 | 3.523 | 3.459 | 4.326 | 3.438 |
| **Combined** | **93,333** | **1,932** | **45** | **3.279** | **3.391** | **3.916** | **3.276** |

MAE is the mean absolute difference between actual and predicted counts per company-day. Lower values are better. The combined figure weights each scored company-day equally.

The fixed 50/50 blend averages ridge and the four-week weekday forecast for each company-day. It led in three periods. Its combined margin over ridge was 0.003 complaints per company-day after rounding. This retrospective comparison does not establish a lasting improvement. The next-day plan selects the lowest-error method after the evaluation window closes. Assess that selection rule on future observations before attributing any accuracy gain to it.

**Method.** In each period, companies qualify with 84 or more complaints in the first 28 days. The next 28 days provide training examples. Daily forecasts for the last 28 days use only preceding observations. The cohort is reselected in each period. The evaluation covers 112 test days across the four periods. The 45 flags are candidates for review. They cannot establish incident detection accuracy, fraud or time savings.

**Reproduce.** Run `node validate.js --check` from the repository root. It reads the three compressed aggregate snapshots here plus the original snapshot.json and checks the results against [results.csv](results.csv). No network access is required. Each input preserves the source URL and retrieval date from the [CFPB](https://www.consumerfinance.gov/data-research/consumer-complaints/). These retrospective snapshots include later publications and corrections. An actual real-time forecast would need data as known on each prediction date.
