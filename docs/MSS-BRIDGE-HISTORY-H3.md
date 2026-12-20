# H2.1 / H3 / H4 local — ZIP 90(1)

The reference ZIP 90(1) contains the original H1 files, byte-identical to ZIP 90, not the previously delivered H2 files. This cumulative patch reinstalls H2 and adds a native/UI revision check. Save the existing H1 batch before installing; never uninstall the pilot. Use the same profile/account context to find existing archives.

H2.1 uses bounded retry and skip for recognized mismatching details, retaining the original strict signature check. Unsafe screens, duplicate indistinguishable cards and storage failure can still stop the session intentionally. Checkpoint persists progressively. Full 100 reports / 15 min, quick 2000 summaries. No exact scroll resume. Old H1 drafts in RAM cannot be recovered after replacement.

H3 provides explicit name-to-local-profile associations, exact unique suggestions only, and persistent IndexedDB v2 mappings in a separate store without deleting existing matches. Same-name source users cannot be distinguished without additional source identifiers. Mapping is scoped to the current archive, not shared across other account/profile contexts.

H4 local provides per-profile external match totals and documented legs/darts/weighted mean, excluding self-match conflicts and duplicate IDs. It does NOT insert into History V4 or combine native and external stats, and does not synchronize cloud. Missing data not fabricated. Averages weighted by darts for reports with both fields; source averages may be rounded. No SQL or release manifest changes.

Run from the root (save existing lot first): `powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\install-history-pilot-h3.ps1` (execution policy only for this process). Script verifies revision markers, rebuilds web, syncs native, forces Gradle task rerun, installs the same pilot ID. Inspect H2.1-H3 logs on the phone and verify mismatch retry/skip. Native compilation/device behavior and real IndexedDB upgrade not tested in this environment. H5 cloud and global history/stats integration remain future work.
