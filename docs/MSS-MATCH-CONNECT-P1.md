# MSS MATCH CONNECT — P1
Experimental branch. In the X01 tournament admin result editor, choose a JSON file in the portable MSS v1 envelope. Review and save using the existing workflow. No external API or OAuth is implemented. Provider and match ID are user declarations, not proof. Match by distinct exact player names (case insensitive). Deduplication is scoped to the current tournament. Only leg-based X01 is intended; review rules and results before saving.
Example (fictional):
```json
{"schema":"mss.match.v1","sport":"darts","mode":"x01","status":"finished","scoreUnit":"legs","provider":"dartcounter","externalMatchId":"example-01","players":[{"name":"NICO","score":3},{"name":"THOMAS","score":1}]}
```
Optional player fields: fastestLeg (dart count), visits (array of 0–180 integers).
Optional legs: array of objects containing winnerIndex (0 or 1) and players (same order as top-level players; each has optional visits and darts). Do not combine overall visits with leg visits. Missing values stay missing; a partial leg log is not a full match record.
Run the regression: `node --experimental-strip-types tools/test-match-connect-p1.ts`.
Next: provider-authorized server OAuth/consent, external account IDs and mapping, native provider adapters, persistent provenance and global idempotency, review queue, personal history and live sync. Never store external passwords in the client or call undocumented provider APIs without permission.
