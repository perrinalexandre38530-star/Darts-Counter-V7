param(
 [Parameter(Mandatory=$true)][string]$Package,
 [string]$Serial,
 [string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'history-pilot-adb.ps1')
if ($Package -notmatch '^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$' -or
    $Package -match '^com\.android\.' -or $Package -match '^com\.multisportsscoring\.app(\.|$)') {
 throw 'Choisir le package exact de l application de flechettes, pas MSS ni un ecran systeme.'
}
$adb = Get-HistoryAdb
$device = Get-HistoryDevice $adb $Serial
$exists = @(& $adb -s $device shell pm path $Package)
if ($LASTEXITCODE -ne 0 -or !($exists -match '^package:')) { throw 'Application cible non trouvee.' }
if (!$OutputDirectory) {
 $root = [Environment]::GetFolderPath('MyDocuments')
 if (!$root) { throw 'Preciser -OutputDirectory.' }
 $OutputDirectory = Join-Path (Join-Path $root 'MSS-Adapter-Samples') ((Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+$Package)
}
if (Test-Path -LiteralPath $OutputDirectory) { throw 'Choisir un nouveau dossier pour ne pas melanger les parties.' }
Write-Host "Application cible : $Package"
Write-Host 'Ouvrir uniquement une partie terminee, sans ecran de compte ni notifications.'
Write-Host 'Le XML peut contenir des noms et scores. Aucun envoi automatique. Verifier avant partage.'
if ((Read-Host 'Autoriser la capture XML locale de ces ecrans ? O/N') -ne 'O') { Write-Host 'Annule.'; return }
New-Item -ItemType Directory -Path $OutputDirectory | Out-Null
$OutputDirectory = (Resolve-Path -LiteralPath $OutputDirectory).Path

function Copy-HistoryNode([System.Xml.XmlElement]$Node,[System.Xml.XmlDocument]$Doc,[int]$Depth) {
 if ($Depth -gt 80) { throw 'Arbre trop profond.' }
 if ($Node.Name -ne 'node' -or $Node.GetAttribute('package') -cne $Package -or $Node.GetAttribute('password') -eq 'true') { return }
 $copy = $Doc.CreateElement('node')
 foreach ($attr in @('package','text','content-desc')) {
  $value = $Node.GetAttribute($attr)
  if ($value.Length -gt 1000 -or $value -match '[\x00-\x08\x0B\x0C\x0E-\x1F]') { throw 'Champ XML invalide ou trop long.' }
  $copy.SetAttribute($attr,$value)
 }
 foreach ($child in $Node.ChildNodes) {
  if ($child -is [System.Xml.XmlElement]) {
   $clean = Copy-HistoryNode $child $Doc ($Depth+1)
   if ($clean) { [void]$copy.AppendChild($clean) }
  }
 }
 return ,$copy
}

function Save-HistoryScreen([string]$Role,[int]$Index) {
 $remote = '/sdcard/mss-history-'+[Guid]::NewGuid().ToString('N')+'.xml'
 $raw = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N')+'.xml')
 try {
  & $adb -s $device shell uiautomator dump $remote | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'Capture XML impossible.' }
  & $adb -s $device pull $remote $raw | Out-Host
  if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $raw)) { throw 'Copie XML impossible.' }
  if ((Get-Item -LiteralPath $raw).Length -gt 4000000) { throw 'XML trop volumineux.' }
  $settings = New-Object System.Xml.XmlReaderSettings
  $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
  $settings.XmlResolver = $null
  $reader = [System.Xml.XmlReader]::Create($raw,$settings)
  try {
   $doc = New-Object System.Xml.XmlDocument
   $doc.XmlResolver = $null
   $doc.Load($reader)
  } finally { $reader.Close() }
  if ($doc.DocumentElement.Name -ne 'hierarchy') { throw 'XML Android invalide.' }
  $nodes = $doc.SelectNodes('//node')
  if ($nodes.Count -lt 1 -or $nodes.Count -gt 20000 -or $nodes[0].GetAttribute('package') -cne $Package) { throw 'Ecran non conforme : revenir a l application cible.' }
  $clean = New-Object System.Xml.XmlDocument
  $root = $clean.CreateElement('hierarchy')
  [void]$clean.AppendChild($root)
  foreach ($child in $doc.DocumentElement.ChildNodes) {
   if ($child -is [System.Xml.XmlElement]) {
    $copy = Copy-HistoryNode $child $clean 1
    if ($copy) { [void]$root.AppendChild($copy) }
   }
  }
  $textNodes = $clean.SelectNodes('//node[@text!="" or @content-desc!=""]')
  if ($textNodes.Count -eq 0) { throw 'Aucun texte lisible. Capture manuelle necessaire.' }
  $path = Join-Path $OutputDirectory ('{0:00}-{1}.xml' -f $Index,$Role)
  $clean.Save($path)
  Write-Host "Capture locale : $path"
 } finally {
  Remove-Item -LiteralPath $raw -ErrorAction SilentlyContinue
  & $adb -s $device shell rm -f $remote | Out-Null
  if ($LASTEXITCODE -ne 0) { Write-Warning "Nettoyer le fichier temporaire sur le telephone : $remote" }
 }
}

$roles = @('history','result')
$index = 1
foreach ($role in $roles) {
 $message = if ($role -eq 'history') { 'Afficher la liste des parties terminees' } else { 'Ouvrir le resultat de la meme partie' }
 if ((Read-Host "$message. Entree pour capturer, Q pour quitter") -eq 'Q') { return }
 Save-HistoryScreen $role $index
 $index++
}
while ($index -le 8) {
 $choice = Read-Host 'Page suivante de la meme partie : S=statistiques, I=impacts, Entree=terminer'
 if ($choice -eq '') { break }
 if ($choice -notin @('S','I')) { Write-Host 'Choisir S, I ou Entree.'; continue }
 $role = if ($choice -eq 'S') { 'stats' } else { 'impacts' }
 Save-HistoryScreen $role $index
 $index++
}
Write-Host "Termine. Verifier les XML dans $OutputDirectory"
Write-Host 'Dans MSS : Match Connect > Fichiers > Tester une autre application > Lot XML de l assistant Android.'
Write-Host 'Ajouter manuellement des captures des graphiques si le XML ne contient pas les impacts.'
