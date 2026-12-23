# Helpers shared by the debug installer and the explicit evidence collector.
function Get-HistoryAdb {
 $cmd = Get-Command adb -ErrorAction SilentlyContinue
 if ($cmd) { return $cmd.Source }
 foreach ($sdk in @($env:ANDROID_HOME,$env:ANDROID_SDK_ROOT,(Join-Path $env:LOCALAPPDATA 'Android\Sdk'))) {
  if ($sdk) {
   $candidate = Join-Path $sdk 'platform-tools\adb.exe'
   if (Test-Path -LiteralPath $candidate) { return $candidate }
  }
 }
 throw 'ADB introuvable. Installer Android SDK Platform-Tools ou ajouter adb au PATH.'
}
function Get-HistoryDevice([string]$Adb,[string]$Serial) {
 $lines = @(& $Adb devices)
 if ($LASTEXITCODE -ne 0) { throw 'adb devices a echoue.' }
 $online = @($lines | ForEach-Object { if ($_ -match '^([^\s]+)\s+device\s*$') { $Matches[1] } })
 if ($Serial) {
  if ($online -notcontains $Serial) { throw 'Appareil choisi non connecte ou non autorise.' }
  return $Serial
 }
 if ($online.Count -ne 1) {
  $lines | ForEach-Object { Write-Host $_ }
  throw 'Connecter et autoriser un seul appareil, ou preciser -Serial.'
 }
 return $online[0]
}
