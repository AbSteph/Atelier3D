<#
.SYNOPSIS
  Cree le raccourci Atelier 3D avec sa nouvelle icone Windows.

.DESCRIPTION
  - Cree (ou met a jour) le raccourci "Atelier 3D.lnk" dans le dossier de l'application.
  - Met a jour l'icone de tous les raccourcis du Bureau qui pointent deja vers le lanceur.
  - Avec -Bureau, cree aussi un raccourci propre "Atelier 3D.lnk" sur le Bureau.

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\creer-raccourci.ps1 -Bureau
#>
param([switch]$Bureau)

$ErrorActionPreference = 'Stop'
$app = Split-Path -Parent $PSScriptRoot
$ico = Join-Path $app 'branding\windows\atelier3d.ico'
$target = Join-Path $app 'Lancer Atelier 3D.bat'
if (-not (Test-Path -LiteralPath $ico)) { throw "Icone introuvable : $ico" }
if (-not (Test-Path -LiteralPath $target)) { throw "Lanceur introuvable : $target" }

$ws = New-Object -ComObject WScript.Shell
$description = 'Atelier 3D - Bibliotheque d''impression 3D'

function Set-AtelierShortcut([string]$ShortcutPath) {
  $sc = $ws.CreateShortcut($ShortcutPath)
  $sc.TargetPath = $target
  $sc.WorkingDirectory = $app
  $sc.IconLocation = "$ico,0"
  $sc.Description = $description
  $sc.WindowStyle = 1
  $sc.Save()
}

# 1. Raccourci dans le dossier de l'application (toujours mis a jour)
$appShortcut = Join-Path $app 'Atelier 3D.lnk'
Set-AtelierShortcut $appShortcut
Write-Output "Raccourci de l'application : $appShortcut"
Write-Output "  Icone : $ico,0"

# 2. Raccourcis existants sur le Bureau pointant vers le lanceur
$desktop = [Environment]::GetFolderPath('Desktop')
$existing = @()
if (Test-Path -LiteralPath $desktop) {
  Get-ChildItem -LiteralPath $desktop -Filter '*.lnk' -File -ErrorAction SilentlyContinue | ForEach-Object {
    $s = $ws.CreateShortcut($_.FullName)
    if ($s.TargetPath -eq $target) {
      $s.IconLocation = "$ico,0"
      if (-not $s.WorkingDirectory) { $s.WorkingDirectory = $app }
      if (-not $s.Description) { $s.Description = $description }
      $s.Save()
      $existing += $_.Name
      Write-Output "Raccourci du Bureau mis a jour : $($_.Name)"
    }
  }
}
if (-not $existing) { Write-Output "Aucun raccourci existant vers Atelier 3D sur le Bureau." }

# 3. Raccourci propre optionnel sur le Bureau
if ($Bureau) {
  $clean = Join-Path $desktop 'Atelier 3D.lnk'
  Set-AtelierShortcut $clean
  Write-Output "Raccourci du Bureau cree : $clean"
}

# 4. Rafraichir le cache d'icones de Windows
try { & ie4uinit.exe -show 2>$null | Out-Null } catch { }
Write-Output 'Termine.'
