"use strict";
const fs = require("node:fs"),
  http = require("node:http"),
  crypto = require("node:crypto");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
const { Pool } = require("pg"),
  analyze = require("./engine");
const read = (file) => fs.readFileSync(__dirname + "/" + file, "utf8");
const engine = read("engine.js"),
  nlp = read("analyst.js"),
  template = read("template.html");
const safe = (x) => JSON.stringify(x).replaceAll("<", "\\u003c");
const { history, panel } = require("./operations");
async function download() {
  const { stdout } = await exec(
    "python3",
    [__dirname + "/refresh.py", "--json"],
    { maxBuffer: 32 * 1024 * 1024, timeout: 210000 },
  );
  return JSON.parse(stdout);
}
async function notify(result, url, send = fetch) {
  if (!url || !result.inserted || !result.alerts) return "skipped";
  try {
    if (new URL(url).protocol !== "https:") return "invalid endpoint";
    const response = await send(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text:
          "BankSense through " +
          result.end +
          " · " +
          result.complaints +
          " complaints · " +
          result.alerts +
          " flagged company-days. Open the private queue to review.",
      }),
    });
    return response.ok ? "delivered" : "failed";
  } catch {
    return "failed";
  }
}
async function launch(port = 8080, fetchData = download) {
  const { DATABASE_URL, JOB_KEY, REVIEW_KEY } = process.env;
  if (
    !DATABASE_URL ||
    !JOB_KEY ||
    !REVIEW_KEY ||
    JOB_KEY === REVIEW_KEY ||
    Math.min(JOB_KEY.length, REVIEW_KEY.length) < 24
  )
    throw Error(
      "Supply DATABASE_URL and two different keys of at least 24 characters.",
    );
  const accounts = process.env.REVIEW_USERS
    ? JSON.parse(process.env.REVIEW_USERS)
    : [{ name: "analyst", key: REVIEW_KEY, role: "analyst" }];
  if (!Array.isArray(accounts) || !accounts.length)
    throw Error("Missing review users");
  const users = new Map(),
    keys = new Set([JOB_KEY]);
  for (const { name, key, role } of accounts) {
    if (
      typeof name !== "string" ||
      !/^[a-zA-Z0-9._-]{1,64}$/.test(name) ||
      users.has(name) ||
      typeof key !== "string" ||
      key.length < 24 ||
      keys.has(key) ||
      !["viewer", "analyst"].includes(role)
    )
      throw Error("Invalid review user configuration");
    keys.add(key);
    users.set(name, {
      role,
      auth: "Basic " + Buffer.from(name + ":" + key).toString("base64"),
    });
  }
  const db = new Pool({ connectionString: DATABASE_URL });
  await db.query(read("schema.sql"));
  async function ingest(data) {
    const r = analyze(data),
      id = crypto
        .createHash("sha256")
        .update(JSON.stringify(data.rows))
        .update(engine)
        .digest("hex");
    const summary = {
      id,
      end: r.days[83],
      complaints: data.total,
      monitored: r.cohort.length,
      alerts: r.alerts.length,
      mae: r.mae,
      top: r.alerts.slice(0, 3).map((a) => ({
        company: a.b,
        date: a.date,
        received: a.actual,
        predicted: a.expected,
        issue: a.drivers[0]?.issue,
        check: analyze.recommend(a.drivers[0]),
      })),
    };
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      const wrote = await client.query(
        "INSERT INTO bs_runs(id,through_date,source,summary) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
        [id, summary.end, data, summary],
      );
      if (wrote.rowCount)
        await client.query(
          "INSERT INTO bs_alerts SELECT $1,item->>'id',item FROM jsonb_array_elements($2::jsonb) AS item",
          [id, JSON.stringify(r.alerts)],
        );
      await client.query("COMMIT");
      return { ...summary, inserted: !!wrote.rowCount };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
  const bundled = JSON.parse(read("snapshot.json"));
  await ingest(bundled);
  let busy = false;
  // Concurrent status readers can share one in-flight query. Never cache a finished result.
  let pending;
  function readStatus() {
    if (!pending) pending = history(db).finally(() => { pending = undefined; });
    return pending;
  }
  const origin=process.env.PUBLIC_ORIGIN;
  if(origin && (!origin.startsWith("https://") || new URL(origin).origin!==origin))
    throw Error("PUBLIC_ORIGIN must be an HTTPS origin without a path");
  const server = http.createServer(async (req, res) => {
    const nonce=crypto.randomBytes(24).toString("base64");
    res.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    function reply(status, body) {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    }
    try {
      if (req.method === "POST" && req.url === "/jobs/refresh") {
        if (req.headers.authorization !== "Bearer " + JOB_KEY)
          return reply(401, { error: "Unauthorized" });
        if (busy) return reply(409, { error: "Refresh already running" });
        busy = true;
        let attempt;
        try {
          const replay = process.env.BS_REPLAY === "1";
          attempt = (
            await db.query(
              "INSERT INTO bs_jobs(mode) VALUES ($1) RETURNING id",
              [replay ? "replay" : "download"],
            )
          ).rows[0].id;
          const result = await ingest(replay ? bundled : await fetchData());
          await db.query(
            "UPDATE bs_jobs SET outcome=$1, run_id=$2, finished_at=clock_timestamp() WHERE id=$3",
            [result.inserted ? "new" : "unchanged", result.id, attempt],
          );
          const notification = await notify(result, process.env.ALERT_WEBHOOK);
          return reply(200, { ...result, attempt, notification });
        } catch (error) {
          if (attempt)
            await db.query(
              "UPDATE bs_jobs SET outcome='failed', finished_at=clock_timestamp() WHERE id=$1",
              [attempt],
            );
          throw error;
        } finally {
          busy = false;
        }
      }
      const auth = req.headers.authorization || "";
      const actor = Buffer.from(auth.slice(6), "base64")
        .toString()
        .split(":")[0];
      const account = users.get(actor);
      if (
        !account ||
        Buffer.byteLength(auth) !== Buffer.byteLength(account.auth) ||
        !crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(account.auth))
      ) {
        res.setHeader("WWW-Authenticate", 'Basic realm="BankSense"');
        return reply(401, { error: "Sign in" });
      }
      if (req.method === "GET" && req.url === "/operations")
        return reply(200, await readStatus());
      if (req.method === "GET" && req.url === "/") {
        const run = (
          await db.query(
            "SELECT id,source FROM bs_runs ORDER BY through_date DESC,created_at DESC LIMIT 1",
          )
        ).rows[0];
        const reviews = Object.fromEntries(
          (
            await db.query(
              "SELECT * FROM bs_queue WHERE run_id=$1 AND version>0",
              [run.id],
            )
          ).rows.map((v) => [
            v.case_id,
            {
              state: v.status,
              time: v.saved_at,
              note: v.review_text,
              reviewer: v.reviewer,
              outcome: v.outcome,
              version: v.version,
            },
          ]),
        );
        const log = panel(await history(db));
        const html = template
          .replace('<div id="metrics"', () => log + '<div id="metrics"')
          .replace("<script>",'<script nonce="'+nonce+'">document.getElementById("printSummary").onclick=()=>window.print();')
          .replace('onclick="print()"','id="printSummary"')
          .replace("/*ENGINE*/", () => engine)
          .replace("/*ANALYST*/", () => nlp)
          .replace("null /*BACKEND*/", () =>
            safe({ run: run.id, reviews, role: account.role, actor }),
          )
          .replace("SNAPSHOT_PLACEHOLDER", () => safe(run.source));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(html);
      }
      if (req.method === "POST" && req.url === "/review") {
        if (account.role !== "analyst")
          return reply(403, { error: "Read only" });
        if (
          req.headers["sec-fetch-site"] === "cross-site" ||
          req.headers["content-type"] !== "application/json" ||
          (req.headers.origin &&
            req.headers.origin !== (origin || "http://" + req.headers.host))
        )
          return reply(403, { error: "Invalid origin or content type" });
        let content = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          content += chunk;
          if (content.length > 70000) return reply(413, { error: "Too long" });
        }
        let body;
        try {
          body = JSON.parse(content);
        } catch {
          return reply(400, { error: "Invalid JSON" });
        }
        const {
          run,
          id,
          version,
          state,
          note,
          outcome = "Unclassified",
        } = body || {};
        if (
          typeof run !== "string" ||
          typeof id !== "string" ||
          !Number.isSafeInteger(version) ||
          version < 0 ||
          typeof note !== "string" ||
          !["Confirmed", "Dismissed", "Unclassified"].includes(outcome) ||
          (state !== "Closed" && outcome !== "Unclassified") ||
          note.length > 10000 ||
          !["Open", "Closed", "Investigating"].includes(state) ||
          (state === "Closed" && !note.trim())
        )
          return reply(400, { error: "Invalid review" });
        const saved = await db.query(
          "INSERT INTO bs_reviews(run_id,case_id,version,state,note,full_note,reviewer,outcome) SELECT run_id,case_id,version+1,$4,left($5,600),$5,$6,$7 FROM bs_queue WHERE run_id=$1 AND case_id=$2 AND version=$3 ON CONFLICT DO NOTHING RETURNING version,state,full_note AS note,reviewer,outcome,saved_at AS time",
          [run, id, version, state, note, actor, outcome],
        );
        return saved.rowCount
          ? reply(200, saved.rows[0])
          : reply(409, { error: "Reload this case" });
      }
      reply(404, { error: "Unknown endpoint" });
    } catch (e) {
      console.error("Request failed", e.code || e.name);
      reply(500, { error: "Operation failed. Previous data retained." });
    }
  });
  await new Promise((ok, fail) =>
    server
      .once("error", fail)
      .listen(port, process.env.BIND_HOST || "127.0.0.1", ok),
  );
  return { server, db };
}
module.exports = launch;
if (require.main === module)
  launch()
    .then(() => console.log("BankSense ready on port 8080"))
    .catch((e) => {
      console.error(e.code || e.message);
      process.exit(1);
    });

module.exports.notify = notify;
