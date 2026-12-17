"use strict";
async function history(db) {
  const { rows } = await db.query(`
    SELECT j.id, j.started_at, j.finished_at, j.mode,
      CASE WHEN outcome='running' AND started_at < now()-interval '5 minutes'
        THEN 'overdue' ELSE outcome END AS outcome,
      r.summary->>'end' AS through_date, r.summary->>'complaints' AS complaints,
      r.summary->>'alerts' AS alerts
    FROM bs_jobs j LEFT JOIN bs_runs r ON r.id=j.run_id
    ORDER BY j.id DESC LIMIT 30`);
  const {rows:[health]} = await db.query(`
    SELECT max(finished_at) AS last_download,
           coalesce(max(finished_at) < now() - interval '26 hours',true) AS needs_check
    FROM bs_jobs WHERE mode='download' AND outcome IN ('new','unchanged')`);
  return {...health, rows};
}

function panel({last_download, needs_check, rows}) {
  const when = t => t ? new Date(t).toISOString().replace('T',' ').slice(0,19) : 'None recorded';
  return `<details><summary>Refresh history · ${needs_check?'Check schedule':'Recent download'}</summary>
    <p>Last successful download (UTC) · ${when(last_download)}. Replays do not count as downloads.
    Check n8n if no download has succeeded within 26 hours. This log records refresh requests, not scheduler activation.</p>
    <div class="scroll"><table><tr><th>Start (UTC)</th><th>Mode</th><th>Result</th><th>Data through</th><th>Cases</th><th>Flags</th></tr>
    ${rows.map(j=>`<tr><td>${when(j.started_at)}</td><td>${j.mode}</td><td>${j.outcome}</td><td>${j.through_date??'—'}</td><td>${j.complaints??'—'}</td><td>${j.alerts??'—'}</td></tr>`).join('')}
    </table></div>${rows.length?'':'<p>No refresh attempts yet. Run the n8n workflow once.</p>'}</details>`;
}
module.exports={history,panel};
