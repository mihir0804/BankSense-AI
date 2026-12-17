const assert = require("node:assert/strict"),
  { answer } = require("./analyst"),
  r = require("./engine")(require("./snapshot"));
const sample = answer("Why was Synchrony flagged?", r);
if (r.days[83] === "2026-11-15" && r.volume.reduce((a, b) => a + b) === 25956) {
  assert.match(sample.text, /59 complaints versus 33.8/);
  assert.match(
    answer("What should I check next?", r, sample.context).text,
    /fee changes/,
  );
}
assert.match(answer("Which model was best?", r).text, /Mean absolute error/);
assert.match(answer("Show the highest score", r).text, /flagged|No alerts/);
assert.match(answer("Where is this data from?", r).text, /CFPB/);
assert.match(answer("Forecast for tomorrow", r).text, /ridge estimates/);
assert.match(answer("How many complaints?", r).text, /combined/);
assert.match(answer("What stock should I invest in?", r).text, /Ask about/);
console.log("PASS: topic routing and analyst follow-up");
const sync = r.cohort.find((a) => a.b.includes("SYNCHRONY"));
if (sync) {
  assert.match(
    answer("How many complaints?", r, null, sync.b).text,
    /SYNCHRONY/,
  );
  const alert = r.alerts.find((a) => a.b === sync.b);
  if (alert)
    assert.equal(
      answer("What should I check next?", r, alert.id, sync.b).context,
      alert.id,
    );
}
assert.match(answer("Top issues", r).text, /Leading issues/);
assert.match(answer("Weekly trend", r).text, /prior week/);
assert.match(answer("Busiest day", r).text, /peak day/);
assert.match(
  answer("Complaints " + r.days[0], r).text,
  new RegExp(" · " + r.volume[0] + " complaints"),
);
assert.match(answer("Complaints 1998-12-31", r).text, /Choose one date/);
if (sync && r.cohort.some((a) => a.b.includes("CITI")))
  assert.match(answer("Compare Citi versus Synchrony", r).text, /Difference/);
assert(r.next.every((x) => x.plan === x[r.ranking[0][2]]));
assert(r.tests.every((t) => t.blend === (t.season + t.expected) / 2));
