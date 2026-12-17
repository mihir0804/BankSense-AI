const assert = require("node:assert/strict"),
  launch = require("./server"),
  { randomBytes } = require("node:crypto");
async function test() {
  if (!process.env.DATABASE_URL?.endsWith("/banksense_test"))
    throw Error("Use an isolated banksense_test database");
  const job = randomBytes(24).toString("hex"),
    password = randomBytes(24).toString("hex");
  Object.assign(process.env, {
    BS_REPLAY: "1",
    JOB_KEY: job,
    REVIEW_KEY: password,
  });
  const { server, db } = await launch(0, async () => {throw Error("Simulated feed failure")});
  const url = "http://127.0.0.1:" + server.address().port,
    auth = "Basic " + Buffer.from("analyst:" + password).toString("base64");
  const send = (path, authorization, body = {}) =>
    fetch(url + path, {
      method: "POST",
      headers: { authorization, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  try {
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await send("/jobs/refresh", auth)).status, 401);
    const run = await (await send("/jobs/refresh", "Bearer " + job)).json();
    assert.equal(run.inserted, false);
    const log = async () => (await fetch(url+"/operations",{headers:{authorization:auth}})).json();
    assert.equal((await fetch(url+"/operations")).status,401);
    const before = await log();
    assert.equal(before.rows[0].outcome,"unchanged");
    assert.equal(before.rows[0].mode,"replay");
    process.env.BS_REPLAY="0";
    assert.equal((await send("/jobs/refresh","Bearer "+job)).status,500);
    const after = await log();
    assert.equal(after.rows[0].outcome,"failed");
    assert.equal(after.last_download,before.last_download);
    assert.equal(after.rows[1].id,run.attempt);
    process.env.BS_REPLAY="1";
    console.log("PASS: protected refresh history, replay detection, simulated feed failure");
    const rows = (
      await db.query("SELECT * FROM bs_queue WHERE run_id=$1", [run.id])
    ).rows;
    assert.equal(rows.length, run.alerts);
    assert(rows.length);
    const v = {
      id: rows[0].case_id,
      run: run.id,
      version: rows[0].version,
      state: "Closed",
      note: "",
    };
    assert.equal((await send("/review", auth, v)).status, 400);
    v.note = "Checked </script> against billing";
    const results = await Promise.all([
      send("/review", auth, v),
      send("/review", auth, v),
    ]);
    assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
    const page = await (
      await fetch(url, { headers: { authorization: auth } })
    ).text();
    assert(page.includes("Refresh history"));
    assert(page.includes("Checked \\u003c/script>"));
    assert(!page.includes("SNAPSHOT_PLACEHOLDER"));
    assert(page.includes('const backend = {"run":'));
    console.log(
      "PASS: PostgreSQL import, duplicate job, auth separation, review validation, concurrent saves, safe dashboard reload",
    );
  } finally {
    server.close();
    await db.end();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
