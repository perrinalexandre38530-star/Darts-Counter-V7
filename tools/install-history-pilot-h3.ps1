param([string]$Serial)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
. (Join-Path $PSScriptRoot 'history-pilot-adb.ps1')
$adb = Get-HistoryAdb
$device = Get-HistoryDevice $adb $Serial
$service = 'android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgeService.java'
$plugin = 'android/app/src/debug/java/com/multisportsscoring/app/HistoryBridgePlugin.java'
$panel = 'src/components/matchConnect/HistoryBridgePanel.tsx'
foreach ($path in @($service,$plugin,$panel,'android/app/src/debug/java/com/multisportsscoring/app/HistoryFastTables.java','android/app/src/debug/java/com/multisportsscoring/app/HistorySectorReader.java','android/app/src/debug/java/com/multisportsscoring/app/SectorChartMath.java','src/components/matchConnect/HistorySectorChart.tsx','src/components/matchConnect/HistoryProfilePanel.tsx','src/lib/matchConnect/historyProfileLinks.ts','tools/test-match-connect-history-h2.mjs')) { if (!(Test-Path $path)) { throw "Fichier manquant : $path" } }
if (!(Select-String -Path $service -SimpleMatch 'REVISION="H8"' -Quiet)) { throw 'Ancien fichier Java : patch non integre.' }
if (!(Select-String -Path $plugin -SimpleMatch 'sourceInfo' -Quiet)) { throw 'Detection Android H8 absente.' }
if (!(Select-String -Path $plugin -SimpleMatch 'HistoryBridgeService.REVISION' -Quiet)) { throw 'Ancien plugin natif : patch non integre.' }
if (!(Select-String -Path $panel -SimpleMatch 'H8' -Quiet)) { throw 'Ancienne interface : patch non integre.' }
$patchMatch = Select-String -Path $service -Pattern 'PATCH="(H[0-9]+)"' | Select-Object -First 1
$patch = if ($patchMatch) { $patchMatch.Matches[0].Groups[1].Value } else { 'H8' }
Write-Host "Protocole H8 / patch $patch : fichiers source verifies."
if (!(Test-Path 'node_modules')) { throw 'Dependances absentes. Executer npm ci puis relancer.' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Build web echoue.' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Sync Android echouee.' }
Push-Location android
try {
 .\gradlew.bat :app:assembleDebug '-PMSS_APPLICATION_ID=com.multisportsscoring.app.historypilot' --rerun-tasks
 if ($LASTEXITCODE -ne 0) { throw 'Build Android echoue.' }
 & $adb -s $device install -r app/build/outputs/apk/debug/app-debug.apk
 if ($LASTEXITCODE -ne 0) { throw 'Installation echouee. Verifier adb devices.' }
} finally { Pop-Location }
$installed = @(& $adb -s $device shell pm path com.multisportsscoring.app.historypilot)
if ($LASTEXITCODE -ne 0 -or !($installed -match '^package:')) { throw 'Le package du pilote est introuvable apres installation.' }
Write-Host "Pilote installe. Verifier H8 / $patch dans MSS. L'application publique n'a pas ete desinstallee."
