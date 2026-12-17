"use strict";
function analyze(data, threshold = 2.5) {
  const sum = (a) => a.reduce((s, n) => s + n, 0),
    mean = (a) => sum(a) / a.length;
  const days = [...new Set(data.rows.map((r) => r[0]))].sort();
  if (
    days.length !== 84 ||
    days.some(
      (d, i) =>
        new Date(Date.parse(days[0]) + 86400000 * i)
          .toISOString()
          .slice(0, 10) !== d,
    )
  )
    throw Error("Need 84 contiguous days");
  const banks = new Map(),
    seen = new Set(),
    volume = days.map(() => 0);
  for (const [d, p, b, k, n] of data.rows) {
    const id = JSON.stringify([d, b, k]);
    if (
      p !== "Credit card" ||
      !b ||
      !k ||
      !Number.isSafeInteger(n) ||
      n <= 0 ||
      seen.has(id)
    )
      throw Error("Invalid or duplicated aggregate");
    seen.add(id);
    if (!banks.has(b))
      banks.set(b, { b, y: days.map(() => 0), issues: new Map() });
    const a = banks.get(b),
      t = days.indexOf(d);
    if (!a.issues.has(k))
      a.issues.set(
        k,
        days.map(() => 0),
      );
    a.issues.get(k)[t] = n;
    a.y[t] += n;
    volume[t] += n;
  }
  if (sum(volume) !== data.total) throw Error("Count mismatch");
  const cohort = [...banks.values()]
    .filter((a) => sum(a.y.slice(0, 28)) >= 84)
    .sort((a, b) => sum(b.y.slice(0, 28)) - sum(a.y.slice(0, 28)));
  if (cohort.length < 2) throw Error("Insufficient history");
  const season = (y, t) => mean([7, 14, 21, 28].map((i) => y[t - i]));
  const features = (y, t) => [
    1,
    y[t - 1],
    y[t - 2],
    y[t - 7],
    mean(y.slice(t - 7, t)),
    mean(y.slice(t - 28, t)),
    season(y, t),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => +(t % 7 === i)),
  ];
  // Pooled ridge regression. Fit from scratch on earlier observations only.
  function fit(t) {
    let m = features(cohort[0].y, t).length;
    let A = Array.from({ length: m }, (_, i) =>
      Array.from({ length: m + 1 }, (_, j) => (i === j && i ? 10 : 0)),
    );
    for (const a of cohort)
      for (let u = 28; u < t; u++) {
        let x = features(a.y, u);
        for (let i = 0; i < m; i++)
          for (let j = 0; j <= m; j++)
            A[i][j] += x[i] * (j === m ? a.y[u] : x[j]);
      }
    for (let i = 0; i < m; i++) {
      let z = A[i][i];
      for (let j = i; j <= m; j++) A[i][j] /= z;
      for (let r = 0; r < m; r++)
        if (r !== i) {
          let f = A[r][i];
          for (let j = i; j <= m; j++) A[r][j] -= f * A[i][j];
        }
    }
    return A.map((row) => row[m]);
  }
  const predict = (w, y, t) =>
    Math.max(0, sum(features(y, t).map((v, i) => v * w[i])));
  const tests = [],
    alerts = [];
  for (let t = 56; t < 84; t++) {
    let w = fit(t);
    for (const a of cohort) {
      const { y, b } = a,
        expected = predict(w, y, t),
        actual = y[t],
        excess = actual - expected;
      const score = excess / Math.sqrt(Math.max(1, expected));
      let row = {
        b,
        t,
        date: days[t],
        expected,
        actual,
        season: season(y, t),
        lag: y[t - 7],
        excess,
        score,
      };
      row.blend = (expected + row.season) / 2;
      tests.push(row);
      if (score >= threshold && excess >= 5) {
        const drivers = [...a.issues]
          .map(([issue, v]) => ({
            issue,
            n: v[t],
            avg: season(v, t),
            diff: v[t] - season(v, t),
          }))
          .filter((d) => d.diff > 0)
          .sort((x, y) => y.diff - x.diff);
        alerts.push({ ...row, drivers, id: days[t] + "|" + b });
      }
    }
  }
  alerts.sort((a, b) => b.score - a.score);
  const mae = (k) => mean(tests.map((r) => Math.abs(r[k] - r.actual)));
  const w = fit(84),
    next = cohort.map((a) => ({
      b: a.b,
      n: predict(w, a.y, 84),
      weekday: season(a.y, 84),
      last: a.y[77],
    }));
  const ranking = [
    ["Ridge", mae("expected"), "n"],
    ["Weekday mean", mae("season"), "weekday"],
    ["Previous week", mae("lag"), "last"],
    ["50/50 blend", mae("blend"), "blend"],
  ].sort((a, b) => a[1] - b[1]);
  for (const a of next) {
    a.blend = (a.n + a.weekday) / 2;
    a.plan = a[ranking[0][2]];
  }
  return {
    ranking,
    custom: !!data.custom,
    blend: mae("blend"),
    days,
    volume,
    cohort,
    banks,
    tests,
    alerts,
    next,
    mae: mae("expected"),
    season: mae("season"),
    lag: mae("lag"),
  };
}
if (typeof module !== "undefined") module.exports = analyze;

function recommend(d) {
  return !d
    ? "Inspect the daily mix across categories."
    : /purchase|statement/i.test(d.issue)
      ? "Check dispute intake, merchant patterns and chargeback backlogs."
      : /fee|interest/i.test(d.issue)
        ? "Check fee changes and statement cycles with billing operations."
        : /Getting/i.test(d.issue)
          ? "Check application processing delays and recent acquisition campaigns."
          : /report|investigation/i.test(d.issue)
            ? "Review dispute turnaround and credit reporting updates."
            : "Compare issue records with service changes and backlog logs.";
}
if (typeof module !== "undefined") module.exports.recommend = recommend;
