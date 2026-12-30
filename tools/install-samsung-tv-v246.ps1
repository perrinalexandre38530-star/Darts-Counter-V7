# MSS Samsung TV V246 — installer le build deja compile, depuis le projet de bureau.
# Aucun fichier source de l'application ne sera modifie par ce script.
# Usage : powershell -NoProfile -ExecutionPolicy Bypass -File ".\tools\install-samsung-tv-v246.ps1"
# Pour compiler a nouveau : ajouter -Rebuild
# La desinstallation peut effacer les donnees LOCALES de l'app sur la television.
[CmdletBinding()]
param(
  [switch]$Rebuild,
  [switch]$KeepOldInstallation
)

$ErrorActionPreference = 'Stop'
$root = 'C:\Users\barto\Desktop\Darts-Counter-V7-GIT'
$tizen = 'C:\tizen-studio\tools\ide\bin\tizen.bat'
$sdb = 'C:\tizen-studio\tools\sdb.exe'
$target = 'QE65Q60BAUXXC'
$hostAddress = '192.168.1.27:26101'
$appId = 'wgIoFKG6GG.MULTISPORTSSCORINGTV'
$stage = Join-Path $root '.mss-samsung-package-stage'
$built = Join-Path $root 'MULTISPORTSSCORINGTV'
$index = Join-Path $built 'index.html'

function Assert-Exists([string]$path, [string]$description) {
  if (-not (Test-Path -LiteralPath $path)) { throw "$description : $path" }
}
function Invoke-Checked([string]$step, [scriptblock]$command) {
  Write-Host "`n=== $step ===" -ForegroundColor Cyan
  & $command
  if ($LASTEXITCODE -ne 0) { throw "ECHEC : $step (code $LASTEXITCODE). Arrêt sans continuer." }
}
function Assert-BuildFresh {
  Assert-Exists $index 'Build Samsung absent'
  Assert-Exists (Join-Path $built 'assets') 'Bundle Samsung assets absent'
  $buildTime = (Get-Item -LiteralPath $index).LastWriteTimeUtc
  $keySources = @(
    'src\App.tsx',
    'src\lib\viewer\ViewerInteractiveBridgeHost.tsx',
    'src\lib\viewer\useViewerInteractiveBridge.ts',
    'src\lib\viewer\viewerUiActionBridge.ts',
    'src\lib\viewer\viewerPublisher.ts',
    'src\lib\viewer\viewerRealtime.ts',
    'src\tv\samsung\SamsungTvApp.tsx',
    'src\tv\samsung\SamsungTvSharedAppHost.tsx',
    'src\tv\samsung\samsung-tv-sync-v244.css'
  )
  $newer = @($keySources | Where-Object {
    $source = Join-Path $root $_
    (Test-Path -LiteralPath $source) -and ((Get-Item -LiteralPath $source).LastWriteTimeUtc -gt $buildTime.AddSeconds(3))
  })
  if ($newer.Count -gt 0) {
    throw "Le build TV est plus ancien que des sources V244/V245 : $($newer -join ', '). Relancer avec -Rebuild."
  }
}

Assert-Exists $root 'Projet de bureau introuvable'
Assert-Exists $tizen 'Tizen Studio introuvable'
Assert-Exists $sdb 'Samsung SDB introuvable'
Set-Location -LiteralPath $root

Write-Host 'MSS Samsung TV V246 — installation depuis le PROJET LOCAL EXISTANT.' -ForegroundColor Green
Write-Host "Projet : $root"
Write-Host "TV : $target ($hostAddress)"

foreach ($file in @(
  'src\lib\viewer\viewerUiActionBridge.ts',
  'src\lib\viewer\ViewerInteractiveBridgeHost.tsx',
  'tools\test-samsung-v244-live-sync.mjs',
  'tools\test-samsung-v245-boot-hooks.mjs',
  'tools\prepare-samsung-tv-package.mjs'
)) { Assert-Exists (Join-Path $root $file) 'Fichier requis absent' }

Invoke-Checked 'V244 : synchronisation logique' { node '.\tools\test-samsung-v244-live-sync.mjs' }
Invoke-Checked 'V245 : hooks React / démarrage' { node '.\tools\test-samsung-v245-boot-hooks.mjs' }

if ($Rebuild) {
  Invoke-Checked 'Compilation Samsung TV (build neuf)' { npm run tv:samsung:build }
} else {
  Assert-BuildFresh
  Write-Host 'Build existant conserve. Aucun recompilage inutile.' -ForegroundColor Green
}
Invoke-Checked 'Precheck Samsung du bundle genere' { npm run tv:samsung:check }

# Prepare uniquement les ressources du build de production; ne copie pas
# Debug, Release, caches Tizen et autres fichiers issus de builds precedents.
Invoke-Checked 'Preparation du paquet Tizen propre' { node '.\tools\prepare-samsung-tv-package.mjs' }
foreach ($file in @('config.xml','index.html','icon.png')) {
  Assert-Exists (Join-Path $stage $file) 'Fichier manquant dans le paquet'
}

# Signature AVANT toute desinstallation, pour que la TV reste intacte
# si la signature Samsung ou le profil de certificats pose probleme.
Invoke-Checked 'Signature Tizen Samsung' {
  & $tizen package -t wgt -s 'MULTISPORTS_SCORING_TV_65' -- "$stage"
}

$wgt = @(Get-ChildItem -LiteralPath $stage -Filter '*.wgt' -File | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1)
if ($wgt.Count -ne 1) { throw 'Package WGT signé introuvable : aucune desinstallation.' }
$installName = 'MULTISPORTS_SCORING.wgt'
$installFile = Join-Path $stage $installName
if ($wgt[0].FullName -ne $installFile) {
  Copy-Item -LiteralPath $wgt[0].FullName -Destination $installFile -Force
}
$package = Get-Item -LiteralPath $installFile
if ($package.Length -lt 1000000) { throw 'Package WGT anormalement petit : abandon.' }
$hash = Get-FileHash -LiteralPath $installFile -Algorithm SHA256
Write-Host ("WGT prêt : {0:N2} Mio ; SHA256 {1}" -f ($package.Length / 1MB), $hash.Hash) -ForegroundColor Green
Write-Host "Fichier : $installFile"

Invoke-Checked 'Connexion TV Samsung' { & $sdb connect $hostAddress }
Invoke-Checked 'Verification des appareils SDB' { & $sdb devices }

if (-not $KeepOldInstallation) {
  Write-Warning 'Desinstallation AVANT installation : les donnees locales Tizen de cette application peuvent etre perdues.'
  Invoke-Checked 'Desinstallation de l ancien MSS sur la TV' {
    & $tizen uninstall -p $appId -t $target
  }
  Invoke-Checked 'Reconnexion TV apres desinstallation' { & $sdb connect $hostAddress }
} else {
  Write-Warning 'Option KeepOldInstallation : installation par-dessus l ancienne version.'
}

Invoke-Checked 'Installation de la nouvelle application sur la TV' {
  & $tizen install -n $installName -t $target -- "$stage"
}

Write-Host "`nINSTALLATION MSS SAMSUNG TV TERMINEE." -ForegroundColor Green
Write-Host 'Lancement et synchronisation telephone/TV : a verifier physiquement.'
Write-Host 'Scenario : Jeux -> X01 -> 3 scores successifs -> retour -> autre mode -> retour.'
