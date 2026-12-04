# The "TribeCode Release" shortcut: opens the installed TribeCode on the released version.
# TribeCode Dev shows the newest work in the same window (tribecode://working), and the app remembers that.
# So when the Dev server is running, this asks the window to go back to the installed version.
$exe = Join-Path $env:LOCALAPPDATA 'TribeCode\tribecode.exe'
if (-not (Test-Path $exe)) { exit 1 }
$running = [bool](Get-Process -Name tribecode -ErrorAction SilentlyContinue)
$devUp = $false
try { $devUp = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://localhost:4848/api/health').StatusCode -eq 200 } catch {}
if ($running) { if ($devUp) { Start-Process $exe 'tribecode://installed' } else { Start-Process $exe }; exit 0 }
Start-Process $exe
if ($devUp) { Start-Sleep -Seconds 4; Start-Process $exe 'tribecode://installed' }   # after the app's own start-up, so it wins
