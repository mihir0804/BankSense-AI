"use strict";
const fs = require("node:fs"),
  crypto = require("node:crypto"),
  analyze = require("./engine.js");
process.chdir(__dirname);
const raw = fs.readFileSync("snapshot.json"),
  data = JSON.parse(raw),
  r = analyze(data);
const id =
  r.days[83] +
  "-" +
  crypto
    .createHash("sha256")
    .update(raw)
    .update(fs.readFileSync("engine.js"))
    .update(fs.readFileSync("agent.js"))
    .digest("hex")
    .slice(0, 12);
const out = "runs/" + id;
fs.mkdirSync("runs", { recursive: true });
if (fs.existsSync(out)) {
  console.log("Already processed", out);
  process.exit(0);
}
const tmp = fs.mkdtempSync("runs/.pending-");
const tasks = r.alerts.map((a) => ({
  ...a,
  recommendation: analyze.recommend(a.drivers[0]),
  requiresReview: true,
}));
const brief = [
  "# Credit card complaint review • " + r.days[83],
  "",
  "Which companies saw unexpected jumps and what needs review?",
  "",
  data.total +
    " source complaints. " +
    r.tests.length +
    " company-days monitored. " +
    tasks.length +
    " review tasks.",
  "",
  "Mean absolute errors for ridge, weekday average and previous week were " +
    [r.mae, r.season, r.lag].map((v) => v.toFixed(2)).join(", ") +
    ".",
  "",
  "These are statistical flags. Verify before escalating.",
  "",
];
for (const t of tasks) {
  let d = t.drivers[0];
  brief.push(
    "## " + t.date + " • " + t.b,
    "",
    t.actual + " complaints against " + t.expected.toFixed(1) + " expected.",
    d
      ? d.issue +
          " increased to " +
          d.n +
          " from a weekday average of " +
          d.avg.toFixed(2) +
          "."
      : "No positive category contribution.",
    t.recommendation,
    "",
  );
}
fs.writeFileSync(tmp + "/brief.md", brief.join("\n"));
fs.writeFileSync(
  tmp + "/tasks.json",
  JSON.stringify(
    { source: data.source, downloaded: data.downloaded, id, tasks },
    null,
    2,
  ),
);
fs.renameSync(tmp, out);
console.log("Saved", out);
