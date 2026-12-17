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
