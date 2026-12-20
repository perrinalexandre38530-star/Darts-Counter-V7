# MSS RC20 / V80(3) - generation d'un AAB candidat, pas validation de publication.
$ErrorActionPreference = 'Stop'
if (!(Test-Path 'package.json') -or !(Test-Path 'android/app/build.gradle')) { throw 'Lancer depuis la racine du projet MSS.' }
$pkg = Get-Content package.json -Raw | ConvertFrom-Json
if ($pkg.version -ne '1.0.0-rc20' -or (Get-Content config/release-version.json -Raw | ConvertFrom-Json).versionCode -ne 21) { throw 'Version inattendue.' }
Write-Warning 'Suite Wave61 non validee : AAB candidat uniquement. Ne pas publier en production avant validation.'
$env:MSS_ANDROID_LOCAL_MEDIA_MAX_MB = '300'
$steps = @(
    'npm run version:check',
    'node tools/migrate-academy-models-v71.mjs',
    'node tools/prepare-android-rc20-baseline.mjs',
    'npm run typecheck',
    'node tools/test-match-bridge-rc20-disabled.mjs',
    'npm run test:health-connect',
    'npm run test:android-store-v1',
    'npm run test:admob-native',
    'npm run test:play-billing',
    'npm run test:android-jdk',
    'npm run version:sync',
    'npm run build',
    'npm run android:strip-content-packs',
    'npm run android:optimize-local-media',
    'npm run android:media-budget',
    'npx cap sync android',
    'npm run android:configure-awena-translation',
    'npm run android:configure-admob',
    'npm run android:configure-play',
    'npm run admob:release-check',
    'npm run android:release-check',
    'npm run version:check',
    'npm run android:play:signing-check',
    'node ./tools/run-android-gradle.mjs bundleRelease',
    'npm run android:content-budget',
    'npm run android:play:verify-aab'
)
$start = Get-Date
foreach ($step in $steps) {
    Write-Host "`n>>> $step" -ForegroundColor Cyan
    & cmd.exe /d /c $step
    if ($LASTEXITCODE -ne 0) { throw "Echec: $step (code $LASTEXITCODE). AAB non valide." }
}
 $aab = Get-Item 'android/app/build/outputs/bundle/release/app-release.aab'
if ($aab.LastWriteTime -lt $start) { throw 'AAB ancien : ne pas importer.' }
# Inspect every module manifest in the actual final AAB (protobuf XML uses UTF-8 strings).
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($aab.FullName)
try {
    $manifests = @($zip.Entries | Where-Object { $_.FullName -match '^[^/]+/manifest/AndroidManifest\.xml$' })
    if (!($manifests | Where-Object { $_.FullName -eq 'base/manifest/AndroidManifest.xml' })) { throw 'Manifeste base absent de AAB.' }
    foreach ($entry in $manifests) {
        $stream = $entry.Open()
        $buffer = New-Object System.IO.MemoryStream
        try {
            $stream.CopyTo($buffer)
            $text = [System.Text.Encoding]::UTF8.GetString($buffer.ToArray())
            if ($text.Contains('FOREGROUND_SERVICE_MEDIA_PROJECTION') -or $text.Contains('MatchBridgeCaptureService')) { throw ('Capture automatique encore presente : ' + $entry.FullName) }
            if ($entry.FullName -eq 'base/manifest/AndroidManifest.xml') {
                if (!$text.Contains('1.0.0-rc20') -or !$text.Contains('FOREGROUND_SERVICE_LOCATION')) { throw 'Version RC20 ou autorisation GPS absente du manifeste final.' }
            }
        } finally { $stream.Dispose(); $buffer.Dispose() }
    }
} finally { $zip.Dispose() }
Write-Host 'AAB final : aucune autorisation MEDIA_PROJECTION ni service MatchBridgeCaptureService detectes.' -ForegroundColor Green
$aab | Select-Object FullName, Length, LastWriteTime
Write-Warning 'AAB candidat signe et controle. Wave61 reste a valider avant publication.'
