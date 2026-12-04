# Gives each kind of TribeCode its own clear Desktop shortcut, the same way Lens does (LensUI tools\fresh\Setup-LensCopies.ps1).
#
#   powershell -ExecutionPolicy Bypass -File Tools\Setup-TribeCode-Dev.ps1
#
#   TribeCode Dev       the Working copy: main from CamptonsWorld/TribeCode, run from source at
#                       http://localhost:4848 in its own window. No .exe to build: it pulls new work every 20 s
#                       and reloads by itself. Uses a test tribe (Desktop\TribeCode\Working\tribe-data).
#                       Teal flame with a DEV tag.
#   TribeCode Test      a 24-hour test tribe for friends (docs/TEST-LINK.md): the same code as Dev, its own folder
#                       (%USERPROFILE%\TribeCode-Test) and port (4949), in its own window. Amber flame with a TEST tag.
#   TribeCode Release   the installed app (%LOCALAPPDATA%\TribeCode), the newest GitHub release, exactly what a
#                       stranger downloads. Updates itself (Restart to update). Uses your real tribe. Orange flame.
#
# Both show in the same frameless TribeCode window (no Windows title bar). Dev starts the Working server and
# restarts the app, which opens it (a WORKING tag on the profile button) once "Open the Working version" has been
# picked in the profile menu. Release stops the Working server and restarts the app on the released version.
# Without the desktop app installed, Dev opens in an Edge app window instead.
#
# What it does: refreshes Desktop\TribeCode with these launchers (they point at CamptonsWorld, not the old
# orionopenwow repo; tribe data is never touched), installs or updates the Release app, makes the two
# shortcuts (the old "TribeCode" shortcut becomes "TribeCode Release"), and starts TribeCode Dev.
param([switch]$NoStart)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
$src  = Split-Path -Parent $PSScriptRoot                     # the folder this kit lives in
$desk = [Environment]::GetFolderPath('Desktop')
$home2 = Join-Path $desk 'TribeCode'
$exe  = Join-Path $env:LOCALAPPDATA 'TribeCode\tribecode.exe'
$icons = Join-Path $env:LOCALAPPDATA 'TribeCode-shortcuts'
$shell = New-Object -ComObject WScript.Shell
function Shortcut([string]$name, [string]$target, [string]$arguments, [string]$workdir, [string]$icon, [string]$desc, [int]$style = 1) {
  $l = $shell.CreateShortcut((Join-Path $desk "$name.lnk"))
  $l.TargetPath = $target
  $l.Arguments = $arguments
  $l.WorkingDirectory = $workdir
  $l.IconLocation = $icon
  $l.Description = $desc
  $l.WindowStyle = $style                                    # 7 = start minimised
  $l.Save()
  Write-Host "  Shortcut: $name"
}
Write-Host ""; Write-Host "  Setting up TribeCode Dev, TribeCode Test and TribeCode Release" -ForegroundColor White; Write-Host ""

# 1. Fresh launchers in Desktop\TribeCode (scripts only; Working\TribeCode and tribe-data are left alone).
if ((Resolve-Path $src).Path -ne (Join-Path $desk 'TribeCode')) {
  New-Item -ItemType Directory -Force -Path $home2 | Out-Null
  robocopy $src $home2 /E /XD TribeCode tribe-data /XF 'Set up TribeCode Dev.bat' /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Couldn't copy the launchers to $home2 (robocopy $LASTEXITCODE)." }
  $global:LASTEXITCODE = 0
  Write-Host "  Launchers refreshed in $home2"
}

# 2. Icons somewhere that stays put.
New-Item -ItemType Directory -Force -Path $icons | Out-Null
Copy-Item (Join-Path $src 'Tools\icons\*.ico') $icons -Force

# 3. The Release app: install or update to the newest GitHub release.
& (Join-Path $home2 'Tools\tribecode-update.ps1')
$ver = if (Test-Path $exe) { (Get-Item $exe).VersionInfo.ProductVersion } else { 'not installed' }

# 4. Shortcuts.
$old = Join-Path $desk 'TribeCode.lnk'
if (Test-Path $old) { Remove-Item $old -Force; Write-Host "  The old TribeCode shortcut is now TribeCode Release." }
$ps = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
Shortcut 'TribeCode Release' $ps "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$home2\Tools\Open-TribeCode-Release.ps1`"" (Split-Path $exe) `
  (Join-Path $icons 'tribecode-release.ico') "The installed TribeCode, newest release (v$ver). Updates itself. Your real tribe." 7
$work = Join-Path $home2 'Working'
Shortcut 'TribeCode Dev' (Join-Path $env:WINDIR 'System32\cmd.exe') "/c `"$work\Start-Working.bat`"" $work `
  (Join-Path $icons 'tribecode-dev.ico') "TribeCode Dev: every merged PR (main), live from source. Test tribe." 7
$test = Join-Path $home2 'Test'
Shortcut 'TribeCode Test' (Join-Path $env:WINDIR 'System32\cmd.exe') "/c `"$test\Start-Test.bat`"" $test `
  (Join-Path $icons 'tribecode-test.ico') "TribeCode Test: a 24-hour test tribe for friends, separate from your real tribes (port 4949)." 7

Write-Host ""
Write-Host "  TribeCode Release: v$ver" -ForegroundColor Green
Write-Host "  TribeCode Dev: main, pulls new work every 20 s (needs Node.js and Git)" -ForegroundColor Green
Write-Host "  TribeCode Test: a 24-hour test tribe for friends at http://localhost:4949" -ForegroundColor Green
if (-not $NoStart) { Start-Process (Join-Path $desk 'TribeCode Dev.lnk'); Write-Host "  Starting TribeCode Dev (the first start downloads it, about a minute)." }
Write-Host "  Done."
