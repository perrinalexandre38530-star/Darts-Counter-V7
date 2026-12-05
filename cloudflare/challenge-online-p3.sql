-- P3: invitation asynchronous, frozen public record and one verified response.
CREATE TABLE IF NOT EXISTS challenge_online_duels (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  target TEXT NOT NULL,
  objective_key TEXT NOT NULL,
  benchmark_match_id TEXT NOT NULL,
  benchmark_score INTEGER NOT NULL,
  benchmark_accuracy REAL NOT NULL,
  benchmark_streak INTEGER NOT NULL,
  benchmark_darts INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','declined','cancelled')),
  response_match_id TEXT,
  response_score INTEGER,
  response_accuracy REAL,
  response_streak INTEGER,
  response_darts INTEGER,
  outcome TEXT CHECK(outcome IN ('recipient','sender','draw')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT,
  CHECK(sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS idx_challenge_duels_sender ON challenge_online_duels(sender_id,created_at DESC,id);
CREATE INDEX IF NOT EXISTS idx_challenge_duels_recipient ON challenge_online_duels(recipient_id,created_at DESC,id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_challenge_duels_pending ON challenge_online_duels(sender_id,recipient_id,objective_key) WHERE status='pending';
CREATE UNIQUE INDEX IF NOT EXISTS idx_challenge_duels_response
ON challenge_online_duels(recipient_id,response_match_id) WHERE response_match_id IS NOT NULL;

-- Public rules may be shared before the first performance is published.
CREATE TABLE IF NOT EXISTS challenge_public_rules (
  objective_key TEXT PRIMARY KEY,
  target TEXT NOT NULL,
  rule TEXT NOT NULL,
  visits INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_challenge_public_rules_creator ON challenge_public_rules(created_by,created_at);
