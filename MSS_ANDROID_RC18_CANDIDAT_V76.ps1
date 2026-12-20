# MSS RC18 / V76 - generation d'un AAB candidat, pas validation de publication.
$ErrorActionPreference = 'Stop'
if (!(Test-Path 'package.json') -or !(Test-Path 'android/app/build.gradle')) { throw 'Lancer depuis la racine du projet MSS.' }
$pkg = Get-Content package.json -Raw | ConvertFrom-Json
if ($pkg.version -ne '1.0.0-rc18') { throw 'Version inattendue.' }
Write-Warning 'Suite Wave61 non validee : AAB candidat uniquement. Ne pas publier en production avant validation.'
$steps = @(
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
foreach ($step in $steps) {
    Write-Host "`n>>> $step" -ForegroundColor Cyan
    & cmd.exe /d /c $step
    if ($LASTEXITCODE -ne 0) { throw "Echec: $step (code $LASTEXITCODE). AAB non valide." }
}
Get-Item 'android/app/build/outputs/bundle/release/app-release.aab' | Select-Object FullName, Length, LastWriteTime
Write-Warning 'AAB candidat signe et controle. Wave61 reste a valider avant publication.'
