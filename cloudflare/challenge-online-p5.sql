-- P5: per-account acknowledgement of derived duel notifications.
CREATE TABLE IF NOT EXISTS challenge_online_notification_reads (
  user_id TEXT NOT NULL,
  duel_id TEXT NOT NULL,
  event_kind TEXT NOT NULL CHECK(event_kind IN ('invitation','completed','declined','cancelled')),
  read_at TEXT NOT NULL,
  PRIMARY KEY(user_id,duel_id,event_kind),
  FOREIGN KEY(duel_id) REFERENCES challenge_online_duels(id) ON DELETE CASCADE
);
