$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$service = 'android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgeService.java'
$plugin = 'android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgePlugin.java'
$panel = 'src/components/matchConnect/HistoryBridgePanel.tsx'
foreach ($path in @($service,$plugin,$panel,'src/components/matchConnect/HistoryProfilePanel.tsx','src/lib/matchConnect/historyProfileLinks.ts','tools/test-match-connect-history-h2.mjs')) { if (!(Test-Path $path)) { throw "Fichier manquant : $path" } }
if (!(Select-String -Path $service -SimpleMatch 'REVISION="H2.1-H3"' -Quiet)) { throw 'Ancien fichier Java : patch non integre.' }
if (!(Select-String -Path $plugin -SimpleMatch 'HistoryBridgeService.REVISION' -Quiet)) { throw 'Ancien plugin natif : patch non integre.' }
if (!(Select-String -Path $panel -SimpleMatch 'H2.1-H3' -Quiet)) { throw 'Ancienne interface : patch non integre.' }
Write-Host 'H2.1-H3 : fichiers source verifies.'
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build web echoue.' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Sync Android echouee.' }
Push-Location android
try {
 .\gradlew.bat :app:assembleDebug '-PMSS_APPLICATION_ID=com.multisportsscoring.app.historypilot' --rerun-tasks
 if ($LASTEXITCODE -ne 0) { throw 'Build Android echoue.' }
 adb install -r app/build/outputs/apk/debug/app-debug.apk
 if ($LASTEXITCODE -ne 0) { throw 'Installation echouee. Verifier adb devices.' }
} finally { Pop-Location }
Write-Host 'Pilote installe. Verifier H2.1-H3 dans MSS et dans adb logcat -s MssHistoryBridge.'
