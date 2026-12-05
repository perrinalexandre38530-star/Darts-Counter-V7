-- P10: private room notifications, read state per account.
CREATE TABLE IF NOT EXISTS challenge_context_notification_reads (
 user_id TEXT NOT NULL,
 room_code TEXT NOT NULL,
 event_kind TEXT NOT NULL CHECK(event_kind IN ('ready','playing','finished','cancelled')),
 read_at TEXT NOT NULL,
 PRIMARY KEY(user_id,room_code,event_kind)
);
CREATE INDEX IF NOT EXISTS idx_context_notifications_room ON challenge_context_notification_reads(room_code);
