# MULTISPORTS SCORING Samsung TV V244 — from the EXISTING desktop project only.
# Usage in VS Code PowerShell: .\tools\deploy-samsung-tv-v244.ps1
# This will uninstall the old TV app only AFTER the new .wgt was built & signed.
param([switch]$KeepOldInstallation)
$ErrorActionPreference = 'Stop'
$root = 'C:\Users\barto\Desktop\Darts-Counter-V7-GIT'
$tizen = 'C:\tizen-studio\tools\ide\bin\tizen.bat'
$sdb = 'C:\tizen-studio\tools\sdb.exe'
$target = 'QE65Q60BAUXXC'
$host = '192.168.1.27:26101'
$appId = 'wgIoFKG6GG.MULTISPORTSSCORINGTV'

function Check-LastExit([string]$step) {
  if ($LASTEXITCODE -ne 0) { throw "ÉCHEC $step (code $LASTEXITCODE) : TV inchangée si non désinstallée." }
}
if (-not (Test-Path -LiteralPath $root -PathType Container)) { throw "Projet introuvable : $root" }
if (-not (Test-Path -LiteralPath $tizen)) { throw "Tizen Studio introuvable : $tizen" }
if (-not (Test-Path -LiteralPath $sdb)) { throw "Samsung SDB introuvable : $sdb" }
Set-Location $root
foreach ($file in @(
  'src\lib\viewer\viewerUiActionBridge.ts',
  'src\tv\samsung\samsung-tv-sync-v244.css',
  'tools\test-samsung-v244-live-sync.mjs'
)) { if (-not (Test-Path -LiteralPath $file)) { throw "Patch V244 incomplet : $file" } }

Write-Host '=== V244 : contrôles avant toute désinstallation ===' -ForegroundColor Cyan
& node '.\tools\test-samsung-v241-full-sync.mjs'; Check-LastExit 'TEST V241'
& node '.\tools\test-samsung-v242-adaptive.mjs'; Check-LastExit 'TEST V242'
& node '.\tools\test-samsung-v243-layout.mjs'; Check-LastExit 'TEST V243'
& node '.\tools\test-samsung-v244-live-sync.mjs'; Check-LastExit 'TEST V244'
& npm run typecheck; Check-LastExit 'TYPESCRIPT'
& npm run tv:samsung:build; Check-LastExit 'COMPILATION TV'
& npm run tv:samsung:check; Check-LastExit 'CONTROLE TV'
& node '.\tools\prepare-samsung-tv-package.mjs'; Check-LastExit 'PREPARATION PACKAGE'

$stage = Join-Path $root '.mss-samsung-package-stage'
& $tizen package -t wgt -s 'MULTISPORTS_SCORING_TV_65' -- "$stage"
Check-LastExit 'SIGNATURE TIZEN'
$source = Join-Path $stage 'MULTISPORTS SCORING.wgt'
$destination = Join-Path $stage 'MULTISPORTS_SCORING.wgt'
if (-not (Test-Path -LiteralPath $source)) { throw "Package signé absent : $source" }
Copy-Item -LiteralPath $source -Destination $destination -Force
$package = Get-Item -LiteralPath $destination
if ($package.Length -lt 1000000) { throw 'Package anormalement petit : opération interrompue' }
Write-Host "Package signé : $($package.Length) octets — $($package.LastWriteTime)" -ForegroundColor Green
Get-FileHash -LiteralPath $destination -Algorithm SHA256 | Format-List

Write-Host '=== Connexion Samsung TV ===' -ForegroundColor Cyan
& $sdb connect $host; Check-LastExit 'CONNEXION'
& $sdb devices; Check-LastExit 'SDB DEVICES'

if (-not $KeepOldInstallation) {
  Write-Warning "L'ancienne app TV sera désinstallée. Son stockage local Tizen peut être supprimé."
  & $tizen uninstall -p $appId -t $target
  Check-LastExit 'DESINSTALLATION TV'
}
& $sdb connect $host; Check-LastExit 'RECONNEXION'
& $tizen install -n 'MULTISPORTS_SCORING.wgt' -t $target -- "$stage"
Check-LastExit 'INSTALLATION TV'
Write-Host 'MSS SAMSUNG V244 INSTALLE — OUVRIR MSS SUR LA TV POUR TESTER.' -ForegroundColor Green
Write-Host 'Attention : la version téléphone doit aussi recevoir les mêmes fichiers source pour que les commandes soient bidirectionnelles.' -ForegroundColor Yellow
