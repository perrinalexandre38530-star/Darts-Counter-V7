-- MULTISPORTS SCORING — Challenge Online leaderboard (Cloudflare D1)
-- D1 = index léger / meilleur score. R2 = détail complet de la meilleure partie.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS challenge_best_scores (
  objective_key TEXT NOT NULL,
  scope_key TEXT NOT NULL DEFAULT 'public',
  user_id TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT 'Joueur',
  avatar_url TEXT,
  country_code TEXT,
  target TEXT NOT NULL,
  rule TEXT NOT NULL,
  visits INTEGER NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  darts INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  accuracy REAL NOT NULL DEFAULT 0,
  played_count INTEGER NOT NULL DEFAULT 1,
  best_match_id TEXT NOT NULL,
  stats_key TEXT,
  detail_state TEXT NOT NULL DEFAULT 'unchecked',
  source TEXT NOT NULL DEFAULT 'cloudflare',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (objective_key, scope_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_challenge_best_rank
ON challenge_best_scores (
  objective_key,
  scope_key,
  score DESC,
  accuracy DESC,
  best_streak DESC,
  darts ASC,
  updated_at ASC
);

CREATE INDEX IF NOT EXISTS idx_challenge_best_user
ON challenge_best_scores (user_id, objective_key, scope_key);

CREATE TABLE IF NOT EXISTS challenge_submission_receipts (
  user_id TEXT NOT NULL,
  objective_key TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  match_id TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, objective_key, scope_key, match_id)
);

CREATE INDEX IF NOT EXISTS idx_challenge_receipts_date
ON challenge_submission_receipts (submitted_at);

CREATE TABLE IF NOT EXISTS challenge_migration_marks (
  objective_key TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  migrated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  imported_rows INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'supabase-v3',
  PRIMARY KEY (objective_key, scope_key)
);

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
