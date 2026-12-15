-- Dedicated optional D1 database; no changes to MSS user/sync databases.
CREATE TABLE IF NOT EXISTS music_recognition_quota (
  day TEXT NOT NULL,
  bucket TEXT NOT NULL,
  used INTEGER NOT NULL CHECK (used >= 0),
  PRIMARY KEY(day,bucket)
);
