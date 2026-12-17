"use strict";
const guidance =
  typeof module !== "undefined" ? require("./engine").recommend : recommend;
// Multinomial Naive Bayes routes questions to fixed calculations.
// Company names, dates and quantities are resolved separately.
const analyst = (() => {
  const examples = {
    volume:
      "how many complaints received total count volume cases|number of complaints for company|total records dataset size|which company received most complaints highest volume",
    spikes:
      "largest spike highest score worst unusual jump anomaly|show alerts anomalies flagged exceptions spikes|which companies were flagged|how many alerts investigations review queue",
    reason:
      "why was flagged reason behind spike|explain increase what caused this jump|main complaint category leading issue driver cause breakdown|why did it rise",
    next: "what should I check next|recommend action investigate next steps|what can we do recommendation investigate",
    forecast:
      "tomorrow forecast next day prediction|predict future complaint volume|expected complaints next day",
    model:
      "compare model accuracy error performance baseline|which forecast best method mae ridge regression|how accurate was the model",
    source:
      "where does data come from source dates period|what time range coverage snapshot date|when was data collected",
  };
  const tokens = (s) =>
    s
      .toLowerCase()
      .match(/[a-z]+/g)
      ?.filter(
        (w) =>
          !"a of the it they did for what how was is i were you in to this show me which are on with tell about and many most do"
            .split(" ")
            .includes(w),
      ) || [];
  const vocab = new Set(),
    models = Object.entries(examples).map(([intent, text]) => {
      const count = new Map(),
        words = tokens(text);
      for (const w of words) {
        vocab.add(w);
        count.set(w, (count.get(w) || 0) + 1);
      }
      return { intent, count, total: words.length };
    });
  function classify(q) {
    const features = tokens(q).filter((w) => vocab.has(w));
    if (!features.length) return null;
    let ranks = models.map((m) => ({
      intent: m.intent,
      score: features.reduce(
        (s, w) =>
          s + Math.log(((m.count.get(w) || 0) + 1) / (m.total + vocab.size)),
        0,
      ),
    }));
    return ranks.sort((a, b) => b.score - a.score)[0].intent;
  }
  const names = [
    "capital one",
    "citi",
    "synchrony",
    "chase",
    "bank of america",
    "american express",
    "bread financial",
    "wells fargo",
    "goldman",
    "barclays",
    "bancorp",
    "transunion",
    "td bank",
    "navy federal",
    "chime",
    "experian",
    "clgf",
  ];
  function answer(question, r, previous = null, scope = "") {
    const q = question
      .trim()
      .toLowerCase()
      .replace(/amex/g, "american express")
      .replace(/jp morgan|jpmorgan/g, "chase")
      .replace(/citibank/g, "citi");
    const matches = r.cohort.filter(
      ({ b }) =>
        names.some(
          (n) =>
            (b.toLowerCase().includes(n) ||
              (n === "chase" && b.includes("JPMORGAN"))) &&
            new RegExp("\\b" + n + "\\b").test(q),
        ) ||
        (" " + q.replace(/[?!]/g, " ") + " ").includes(
          " " + b.toLowerCase() + " ",
        ),
    );
    const say = (text, context = null) => ({ text, context });
    const total = (values) => values.reduce((a, b) => a + b, 0);
    const group = matches.length
      ? matches
      : scope
        ? r.cohort.filter((a) => a.b === scope)
        : [...r.banks.values()];
    const label = group.length === 1 ? group[0].b : "All companies";
    const series = r.days.map((_, i) => total(group.map((a) => a.y[i])));
    const dates = q.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
    const unsupported =
      /\b(stock|fraud|profit|password|salary|loan|personal|invest|customer|risk)\b/.test(
        q,
      );
    const simple =
      !unsupported &&
      (matches.length ||
        !/\b(for|at|about|from|of|by) (?!all |the |this |last |issue|company|complaints|[0-9])\w+/.test(
          q,
        ));
    if (
      simple &&
      matches.length === 2 &&
      /compare|versus| vs |difference/.test(q)
    ) {
      const counts = group.map((a) => total(a.y));
      return say(
        group.map((a, i) => a.b + " · " + counts[i]).join(" versus ") +
          ". Difference over 84 days · " +
          Math.abs(counts[0] - counts[1]) +
          " complaints.",
      );
    }
    if (simple && matches.length <= 1) {
      if (dates.length && /complaints?|count|volume/.test(q)) {
        const start = r.days.indexOf(dates[0]),
          end = r.days.indexOf(dates[1] || dates[0]);
        if (start < 0 || end < start || dates.length > 2)
          return say(
            "Choose one date or two ordered dates within " +
              r.days[0] +
              " to " +
              r.days[83] +
              ".",
          );
        return say(
          label +
            " · " +
            dates.join(" to ") +
            " · " +
            total(series.slice(start, end + 1)) +
            " complaints.",
        );
      }
      if (
        /week over week|weekly trend|last (7 days|week)|week.on.week/.test(q)
      ) {
        const recent = total(series.slice(-7)),
          prior = total(series.slice(-14, -7));
        return say(
          label +
            " · Seven days through " +
            r.days[83] +
            " · " +
            recent +
            " complaints versus " +
            prior +
            " in the prior week" +
            (prior
              ? " (" + ((recent / prior - 1) * 100).toFixed(1) + "% change)."
              : "."),
        );
      }
      if (/top issues|issue mix|most common issue/.test(q)) {
        const mix = new Map();
        for (const a of group)
          for (const [issue, counts] of a.issues)
            mix.set(issue, (mix.get(issue) || 0) + total(counts));
        return say(
          label +
            " · Leading issues over 84 days · " +
            [...mix]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([i, n]) => i + " (" + n + ")")
              .join(", ") +
            ".",
        );
      }
      if (/busiest day|peak day|most complaints in a day/.test(q)) {
        const high = Math.max(...series);
        return say(
          label +
            " · First peak day across 84 days · " +
            r.days[series.indexOf(high)] +
            " with " +
            high +
            " complaints.",
        );
      }
    }
    const intent = classify(q);
    if (
      !intent ||
      matches.length > 1 ||
      (!matches.length &&
        /\b(for|at|from|about|of) (?!the |all |this |data|complaints|companies|tomorrow|next |forecast|alerts|these |model|records|cases|our |a |my )\w+/.test(
          q,
        ) &&
        !["source", "model"].includes(intent)) ||
      /\b(stock|invest|fraud|guilty|account number|loan|profits?|personal|customer details|password|salary|rbi|sbi|hdfc|icici)\b/.test(
        q,
      )
    )
      return say(
        "Ask about one monitored company, a complaint spike, the forecast, model errors or data coverage. Use a monitored company name or try a suggested question.",
      );
    const prior = previous && r.alerts.find((a) => a.id === previous);
    const follow =
      !matches.length && ["reason", "next"].includes(intent) && prior;
    const b = matches[0]?.b || (follow && prior.b) || scope;
    const all = r.alerts.filter((a) => !b || a.b === b);
    const selected =
      (follow &&
        ["reason", "next"].includes(intent) &&
        previous &&
        r.alerts.find((a) => a.id === previous)) ||
      all[0];
    const range = r.days[56] + " to " + r.days[83];
    const n = (x) => x.toFixed(1);
    if (intent === "source")
      return say(
        (r.custom
          ? "Imported credit card aggregates, "
          : "US CFPB credit card complaints, ") +
          r.days[0] +
          " to " +
          r.days[83] +
          ". We monitor " +
          r.cohort.length +
          " of " +
          r.banks.size +
          " companies. The last 28 days are scored. Publication can lag.",
      );
    if (intent === "model")
      return say(
        "Mean absolute error per company-day over " +
          r.tests.length +
          " predictions: ridge " +
          r.mae.toFixed(2) +
          ", four-week weekday mean " +
          r.season.toFixed(2) +
          ", previous week " +
          r.lag.toFixed(2) +
          ", blend " +
          r.blend.toFixed(2) +
          ". Lowest error · " +
          r.ranking[0][0] +
          ". These errors do not measure alert precision.",
      );
    if (intent === "volume") {
      const totals = [...r.banks]
        .map(([name, v]) => [name, v.y.reduce((s, x) => s + x, 0)])
        .sort((a, b) => b[1] - a[1]);
      const top = b ? totals.find((x) => x[0] === b) : totals[0];
      return say(
        "Across all 84 days, " +
          top[0] +
          " received " +
          top[1].toLocaleString("en-US") +
          " complaints" +
          (b ? "" : ", the highest count") +
          ". All companies combined received " +
          r.volume.reduce((s, x) => s + x, 0).toLocaleString("en-US") +
          ". Counts are not adjusted for company size.",
        b ? selected?.id : null,
      );
    }
    if (intent === "forecast")
      return say(
        "For the day after " +
          r.days[83] +
          ", ridge estimates " +
          n(
            r.next.filter((x) => !b || x.b === b).reduce((s, x) => s + x.n, 0),
          ) +
          " complaints for " +
          (b || "the monitored companies") +
          ". Planning estimate · " +
          n(
            r.next
              .filter((x) => !b || x.b === b)
              .reduce((s, x) => s + x.plan, 0),
          ) +
          " using " +
          r.ranking[0][0] +
          ".",
      );
    if (!selected)
      return say(
        "No alerts for " +
          (b || "this selection") +
          " at the current cutoff during " +
          range +
          ".",
      );
    const a = selected,
      d = a.drivers[0],
      head = a.b + " · " + a.date + ". ";
    if (intent === "next")
      return say(
        head +
          guidance(d) +
          " Verify the cause in internal records before escalation.",
        a.id,
      );
    if (intent === "reason")
      return say(
        head +
          a.actual +
          " complaints versus " +
          n(a.expected) +
          " expected. " +
          (d
            ? "“" +
              d.issue +
              "” rose to " +
              d.n +
              " from " +
              d.avg.toFixed(2) +
              " on average over four matching weekdays. This is a lead, not a confirmed cause."
            : "Review the daily mix."),
        a.id,
      );
    return say(
      all.length +
        " flagged company-days during " +
        range +
        (b ? " for " + b : "") +
        ". Highest score: " +
        head +
        a.actual +
        " received versus " +
        n(a.expected) +
        " expected. Ask “Why?” to see the leading issue.",
      a.id,
    );
  }
  return { classify, answer };
})();
if (typeof module !== "undefined") module.exports = analyst;
