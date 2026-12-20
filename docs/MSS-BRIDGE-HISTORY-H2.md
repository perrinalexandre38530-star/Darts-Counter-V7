# MSS BRIDGE HISTORY H2 — ZIP 90

Before installing, save the 13 H1 reports in the existing local archive. H1's native in-memory draft does not survive replacement of the APK. Keep the existing pilot application ID and do not uninstall it.

H2 retains the strict card/detail signature match. A recognized inconsistent detail is retried once, then skipped with its date and reason; unsafe navigation or identical ambiguous cards still stops the session. A missing header may trigger up to three backward scrolls before retry. The full mode has a maximum of 100 reports, the quick mode collects summaries without opening cards, up to 2,000 summaries, both limited to 15 minutes. Shorter waits and a bounded wait for actual scroll changes are used; speed and completeness need real-device testing. No OCR, arbitrary gestures, private source storage or network access. Debug-only Android service and RC20 production configuration unchanged.

The native draft is written progressively using AtomicFile in the pilot's private storage, scoped to the MSS account/profile context. After interruption, load the preserved draft, review and save it before starting another batch. The next batch skips archived detailed reports by default (or all archived cards in quick mode). Enable enrichment to revisit incomplete reports; a failed card can be retried in a subsequent batch. No exact scroll-position resume; start near the top to ensure coverage. Explicitly clearing a draft does not delete the archive. Export the anomaly journal before clearing or saving the whole draft. If selecting a subset, the draft is retained for review. A complete label means all 16 supported aggregate fields are present for both players, not individual throws. Partial reports are not fabricated. Preview pages are limited to 20 items. Existing IndexedDB archive and match IDs unchanged.

From the repository root in PowerShell:

```powershell
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build web échoué' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Sync Android échouée' }
Set-Location android
.\gradlew.bat :app:assembleDebug '-PMSS_APPLICATION_ID=com.multisportsscoring.app.historypilot'
if ($LASTEXITCODE -ne 0) { throw 'Build Android échoué' }
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Test full mode first: verify continuation after the previously failing card, review the anomaly journal and compare several full and partial reports against the source. Save the batch and restart the pilot to verify persistence. Quick mode only collects summaries. No SQL, cloud integration or production release changes.

Tests run: H1 and H2 JS/TS suites (including actual supplied XML parsed into groups), RC20 static contract, strict TypeScript engine/store, TSX transpilation. Native service behavior is not executed by these tests; Gradle/device testing remains required. No Android SDK in this environment.
