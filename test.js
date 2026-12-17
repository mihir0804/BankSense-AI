const analyze = require("./engine.js"),
  assert = require("node:assert/strict"),
  data = require("./snapshot.json");
const r = analyze(data);
assert.equal(r.tests.length, 28 * r.cohort.length);
assert(r.tests.every((a) => Number.isFinite(a.expected) && a.expected >= 0));
assert(
  r.alerts.every(
    (a) =>
      a.score >= 2.5 && a.excess >= 5 && analyze.recommend(a.drivers[0]).length,
  ),
);
assert.equal(new Set(r.alerts.map((a) => a.id)).size, r.alerts.length);
assert.throws(() => analyze({ ...data, rows: [...data.rows, data.rows[0]] }));
assert.throws(() => analyze({ ...data, total: 0 }));
assert.throws(() =>
  analyze({ ...data, rows: data.rows.filter((a) => a[0] !== r.days[2]) }),
);
let copy = JSON.parse(JSON.stringify(data));
copy.rows.find((a) => a[0] === r.days[83] && a[2] === r.cohort[0].b)[4] += 100;
copy.total += 100;
assert.deepEqual(
  analyze(copy).tests.map((a) => a.expected),
  r.tests.map((a) => a.expected),
);
console.log(
  "Passed coverage, finite predictions, thresholds, unique tasks, duplicate rejection, totals, missing day and future leakage checks.",
);
