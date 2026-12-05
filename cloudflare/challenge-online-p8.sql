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
