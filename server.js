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
const {history,panel} = require("./operations");
async function download() {
  const {stdout} = await exec("python3", [__dirname + "/refresh.py", "--json"],
    {maxBuffer: 32 * 1024 * 1024, timeout: 210000});
  return JSON.parse(stdout);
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
      top: r.alerts
        .slice(0, 3)
        .map((a) => ({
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
  const server = http.createServer(async (req, res) => {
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
          attempt = (await db.query(
            "INSERT INTO bs_jobs(mode) VALUES ($1) RETURNING id",
            [replay ? "replay" : "download"]
          )).rows[0].id;
          const result = await ingest(replay ? bundled : await fetchData());
          await db.query(
            "UPDATE bs_jobs SET outcome=$1, run_id=$2, finished_at=clock_timestamp() WHERE id=$3",
            [result.inserted ? "new" : "unchanged",result.id,attempt]
          );
          return reply(200, {...result,attempt});
        } catch(error) {
          if (attempt) await db.query(
            "UPDATE bs_jobs SET outcome='failed', finished_at=clock_timestamp() WHERE id=$1",
            [attempt]
          );
          throw error;
        } finally {
          busy = false;
        }
      }
      if (
        req.headers.authorization !==
        "Basic " + Buffer.from("analyst:" + REVIEW_KEY).toString("base64")
      ) {
        res.setHeader("WWW-Authenticate", 'Basic realm="BankSense"');
        return reply(401, { error: "Sign in" });
      }
      if (req.method === "GET" && req.url === "/operations")
        return reply(200, await history(db));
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
              note: v.note,
              version: v.version,
            },
          ]),
        );
        const log = panel(await history(db));
        const html = template
          .replace('<div id="metrics"', () => log + '<div id="metrics"')
          .replace("/*ENGINE*/", () => engine)
          .replace("/*ANALYST*/", () => nlp)
          .replace("null /*BACKEND*/", () => safe({ run: run.id, reviews }))
          .replace("SNAPSHOT_PLACEHOLDER", () => safe(run.source));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(html);
      }
      if (req.method === "POST" && req.url === "/review") {
        if (
          req.headers["content-type"] !== "application/json" ||
          (req.headers.origin &&
            req.headers.origin !== "http://" + req.headers.host)
        )
          return reply(403, { error: "Invalid origin or content type" });
        let content = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          content += chunk;
          if (content.length > 5000) return reply(413, { error: "Too long" });
        }
        let body;
        try {
          body = JSON.parse(content);
        } catch {
          return reply(400, { error: "Invalid JSON" });
        }
        const { run, id, version, state, note } = body || {};
        if (
          typeof run !== "string" ||
          typeof id !== "string" ||
          !Number.isSafeInteger(version) ||
          version < 0 ||
          typeof note !== "string" ||
          note.length > 600 ||
          !["Open", "Closed", "Investigating"].includes(state) ||
          (state === "Closed" && !note.trim())
        )
          return reply(400, { error: "Invalid review" });
        const saved = await db.query(
          "INSERT INTO bs_reviews(run_id,case_id,version,state,note) SELECT run_id,case_id,version+1,$4,$5 FROM bs_queue WHERE run_id=$1 AND case_id=$2 AND version=$3 ON CONFLICT DO NOTHING RETURNING version,state,note,saved_at AS time",
          [run, id, version, state, note],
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
