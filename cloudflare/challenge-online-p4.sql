-- P4: immutable publication receipts with the actual score of each accepted attempt.
-- No historical backfill: updated_at on a lifetime record is not a match date.
CREATE TABLE IF NOT EXISTS challenge_online_attempts (
  objective_key TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  match_id TEXT NOT NULL,
  target TEXT NOT NULL,
  rule TEXT NOT NULL,
  visits INTEGER NOT NULL,
  set_mode TEXT NOT NULL DEFAULT 'none',
  set_target INTEGER NOT NULL DEFAULT 0,
  leg_mode TEXT NOT NULL DEFAULT 'none',
  leg_target INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL,
  darts INTEGER NOT NULL,
  best_streak INTEGER NOT NULL,
  accuracy REAL NOT NULL,
  verified INTEGER NOT NULL CHECK(verified IN (0,1)),
  published_at TEXT NOT NULL,
  PRIMARY KEY(objective_key,scope_key,user_id,match_id),
  FOREIGN KEY(objective_key,scope_key,user_id)
    REFERENCES challenge_best_scores(objective_key,scope_key,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_challenge_attempts_period
  ON challenge_online_attempts(objective_key,scope_key,published_at,user_id);
CREATE INDEX IF NOT EXISTS idx_challenge_attempts_activity
  ON challenge_online_attempts(scope_key,published_at DESC,user_id,match_id);
CREATE INDEX IF NOT EXISTS idx_challenge_attempts_session
  ON challenge_online_attempts(scope_key,user_id,match_id,published_at,objective_key);
