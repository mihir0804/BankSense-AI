CREATE TABLE IF NOT EXISTS bs_runs (
  id text PRIMARY KEY, through_date date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  source jsonb NOT NULL, summary jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS bs_alerts (
  run_id text REFERENCES bs_runs, case_id text NOT NULL, evidence jsonb NOT NULL,
  PRIMARY KEY (run_id,case_id)
);
CREATE TABLE IF NOT EXISTS bs_reviews (
  case_id text NOT NULL, version integer NOT NULL CHECK(version>0), run_id text NOT NULL,
  state text NOT NULL CHECK(state IN ('Open','Closed','Investigating')),
  note varchar(600) NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(case_id,version), FOREIGN KEY(run_id,case_id) REFERENCES bs_alerts(run_id,case_id)
);
ALTER TABLE bs_reviews ADD COLUMN IF NOT EXISTS reviewer text;
ALTER TABLE bs_reviews ADD COLUMN IF NOT EXISTS full_note text;
ALTER TABLE bs_reviews ADD COLUMN IF NOT EXISTS outcome text NOT NULL DEFAULT 'Unclassified' CHECK(outcome IN ('Unclassified','Confirmed','Dismissed'));
CREATE OR REPLACE VIEW bs_queue AS
 SELECT a.run_id,a.case_id,a.evidence->>'b' AS company,(a.evidence->>'date')::date AS received_on,
 (a.evidence->>'actual')::integer AS observed,(a.evidence->>'expected')::numeric AS predicted,
 a.evidence->'drivers'->0->>'issue' AS leading_issue,coalesce(v.state,'Open') AS status,
 coalesce(v.version,0) AS version, v.saved_at,v.note,v.reviewer,coalesce(v.full_note,v.note) AS review_text,v.outcome
 FROM bs_alerts a LEFT JOIN LATERAL (
 SELECT * FROM bs_reviews r WHERE r.case_id=a.case_id ORDER BY version DESC LIMIT 1
 ) v ON true;

-- One row per authorised refresh attempt, including duplicate batches.
CREATE TABLE IF NOT EXISTS bs_jobs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  mode text NOT NULL CHECK (mode IN ('download','replay')),
  outcome text NOT NULL DEFAULT 'running' CHECK (outcome IN ('running','new','unchanged','failed')),
  run_id text REFERENCES bs_runs(id),
  CHECK ((outcome='running')=(finished_at IS NULL))
);
CREATE INDEX IF NOT EXISTS bs_jobs_recent ON bs_jobs(started_at DESC);
