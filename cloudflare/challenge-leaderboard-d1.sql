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

-- P5: per-account acknowledgement of derived duel notifications.
CREATE TABLE IF NOT EXISTS challenge_online_notification_reads (
  user_id TEXT NOT NULL,
  duel_id TEXT NOT NULL,
  event_kind TEXT NOT NULL CHECK(event_kind IN ('invitation','completed','declined','cancelled')),
  read_at TEXT NOT NULL,
  PRIMARY KEY(user_id,duel_id,event_kind),
  FOREIGN KEY(duel_id) REFERENCES challenge_online_duels(id) ON DELETE CASCADE
);

-- P7: immutable sector sum for free doubles / triples, kept with the submitted attempt.
CREATE TABLE IF NOT EXISTS challenge_legacy_tie_breaks (
  objective_key TEXT NOT NULL,
  scope_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  match_id TEXT NOT NULL,
  points INTEGER NOT NULL CHECK(points >= 0),
  PRIMARY KEY(objective_key,scope_key,user_id,match_id),
  FOREIGN KEY(objective_key,scope_key,user_id)
    REFERENCES challenge_best_scores(objective_key,scope_key,user_id) ON DELETE CASCADE
);

-- P8: contextual challenges. Match reports are separate from individual records.
-- No names or account identifiers for local opponents are stored or published.
CREATE TABLE IF NOT EXISTS challenge_context_matches (
 id TEXT PRIMARY KEY,
 owner_user_id TEXT NOT NULL,
 source TEXT NOT NULL CHECK(source IN ('local','room')),
 source_id TEXT NOT NULL,
 mode TEXT NOT NULL,
 rule_key TEXT NOT NULL,
 publisher TEXT NOT NULL,
 report_json TEXT NOT NULL,
 darts INTEGER NOT NULL CHECK(darts>0),
 created_at TEXT NOT NULL,
 UNIQUE(owner_user_id,source,source_id)
);
CREATE INDEX IF NOT EXISTS idx_challenge_context_recent ON challenge_context_matches(mode,source,created_at DESC,id);
CREATE INDEX IF NOT EXISTS idx_challenge_context_relay ON challenge_context_matches(mode,source,rule_key,darts,created_at,id);
CREATE TABLE IF NOT EXISTS challenge_context_rooms (
 code TEXT PRIMARY KEY,
 owner_user_id TEXT NOT NULL,
 creation_id TEXT NOT NULL,
 mode TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('waiting','playing','finished','cancelled')),
 revision INTEGER NOT NULL DEFAULT 0,
 state_json TEXT NOT NULL,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 UNIQUE(owner_user_id,creation_id)
);
CREATE INDEX IF NOT EXISTS idx_challenge_context_room_owner ON challenge_context_rooms(owner_user_id,status,expires_at);
CREATE INDEX IF NOT EXISTS idx_challenge_context_room_expiry ON challenge_context_rooms(expires_at);
CREATE TABLE IF NOT EXISTS challenge_context_members (
 user_id TEXT NOT NULL,
 room_code TEXT NOT NULL,
 PRIMARY KEY(user_id,room_code)
);
CREATE INDEX IF NOT EXISTS idx_challenge_context_member_room ON challenge_context_members(room_code);

-- P10: private room notifications, read state per account.
CREATE TABLE IF NOT EXISTS challenge_context_notification_reads (
 user_id TEXT NOT NULL,
 room_code TEXT NOT NULL,
 event_kind TEXT NOT NULL CHECK(event_kind IN ('ready','playing','finished','cancelled')),
 read_at TEXT NOT NULL,
 PRIMARY KEY(user_id,room_code,event_kind)
);
CREATE INDEX IF NOT EXISTS idx_context_notifications_room ON challenge_context_notification_reads(room_code);
