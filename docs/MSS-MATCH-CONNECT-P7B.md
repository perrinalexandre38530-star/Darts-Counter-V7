# MSS MATCH CONNECT — P7B (ZIP 98(1))

P7A is included because it is absent in ZIP98(1). The P6D TournamentView changes and P7B are merged into ZIP98(1) with a three-way merge using ZIP93(1) as the common base; the P50 administration UI and other ZIP98 changes are preserved.

## Use
Tournament > match detail > Photos / Scan > AWENA MATCH SCAN. Scan one to six screenshots, review scores, choose the source application if needed and open the report statistics. All values are editable; blank means unknown. A/B inversion swaps statistics as well as scores and visits. Confirm the full-match scope and save in the normal result editor. The saved report appears in the match's Statistics tab, separately from stats calculated from recorded visits. For guest proofs, scan them in the guest proposal; when the recognized score agrees with the submitted score, load the proposal and OCR stats together, then review and save. No automatic finalization.

The 10 indicators include average3, first9, checkout rate, successes, attempts, 180s, best checkout, fastest leg, best visit, darts played. Fractions use explicitly labeled checkout columns. Recognition uses conservative FR/EN text labels, not proprietary layout templates. A source may be detected by its recognizable textual application name or chosen from the existing 33-app catalog. Multi-page conflicting values are cleared; identical values are not summed. Leg/set sections are not imported as match statistics when explicitly marked. Real screenshots are still needed to tune each provider's layout and OCR accuracy. No native provider connection is added. No automatic conversion to darts/visits or weighted averages from displayed stats. Report data is stored as summary.matchScanReport with player IDs and score, not as verified provider data or canonical per-player aggregate metrics.

## Deployment
Integrate only patch files, publish the web app and Cloudflare Pages Functions. No new Supabase migration, secrets or Edge deployment. R2 guest tests use a simulated store. Full application compilation and live device tests remain necessary.

## Tests
P1, P3, P4, P5, P6A/B/C/D, P7A and P7B tests and the 19 P31 controls were run in Node with a local extension-resolution loader, plus strict TypeScript for the scan engines and syntax transpilation for edited React files. P7B fixtures are synthetic OCR text, not real provider screenshots.
