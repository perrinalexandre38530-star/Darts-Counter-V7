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
