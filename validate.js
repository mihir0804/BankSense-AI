"use strict";
const fs = require("node:fs");
const { gunzipSync } = require("node:zlib");
const assert = require("node:assert/strict");
const analyze = require("./engine");
const dates = ["2026-03-08", "2026-05-31", "2026-08-23"];
const inputs = dates.map((end) =>
  JSON.parse(
    gunzipSync(fs.readFileSync(__dirname + "/validation/" + end + ".json.gz")),
  ),
);
inputs.push(require("./snapshot.json"));
const totals = {
  complaints: 0,
  tests: 0,
  alerts: 0,
  ridge: 0,
  weekday: 0,
  last: 0,
  blend: 0,
};
const table = [
  "start,end,complaints,companies,company_days,alerts,ridge_mae,weekday_mae,previous_week_mae,blend_mae",
];
const round = (x) => x.toFixed(3);
let previous;
for (const data of inputs) {
  const r = analyze(data);
  if (previous)
    assert.equal(Date.parse(r.days[0]) - Date.parse(previous), 86400000);
  previous = r.days[83];
  assert.equal(r.tests.length, r.cohort.length * 28);
  assert(
    r.tests.every((t) => t.t >= 56 && t.t < 84 && Number.isFinite(t.expected)),
  );
  const n = r.tests.length;
  totals.complaints += data.total;
  totals.tests += n;
  totals.alerts += r.alerts.length;
  totals.ridge += n * r.mae;
  totals.weekday += n * r.season;
  totals.blend += n * r.blend;
  totals.last += n * r.lag;
  table.push(
    [
      r.days[0],
      previous,
      data.total,
      r.cohort.length,
      n,
      r.alerts.length,
      round(r.mae),
      round(r.season),
      round(r.lag),
      round(r.blend),
    ].join(","),
  );
}
table.push(
  [
    "Combined",
    "",
    totals.complaints,
    "",
    totals.tests,
    totals.alerts,
    ...[totals.ridge, totals.weekday, totals.last, totals.blend].map((v) =>
      round(v / totals.tests),
    ),
  ].join(","),
);
const csv = table.join("\n") + "\n";
if (process.argv.includes("--check")) {
  assert.equal(
    csv,
    fs.readFileSync(__dirname + "/validation/results.csv", "utf8"),
  );
}
process.stdout.write(csv);
