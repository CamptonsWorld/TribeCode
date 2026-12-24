# The "TribeCode Release" shortcut: the installed TribeCode on the released version.
# TribeCode Dev shows the Working server in the same window, and the app opens it whenever that server is up.
# So this stops the Dev server first, then (re)starts the app plainly. Never pass a tribecode:// link here:
# released builds re-run the launch link on every page load, which loops.
$exe = Join-Path $env:LOCALAPPDATA 'TribeCode\tribecode.exe'
if (-not (Test-Path $exe)) { exit 1 }
$dev = Get-NetTCPConnection -LocalPort 4848 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique
foreach ($id in $dev) {
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
  if ($p -and $p.ParentProcessId) {   # scripts\live.js restarts the server, so stop it too
    $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)" -ErrorAction SilentlyContinue
    if ($parent -and $parent.Name -eq 'node.exe') { Stop-Process -Id $parent.ProcessId -Force -ErrorAction SilentlyContinue }
  }
  Stop-Process -Id $id -Force -ErrorAction SilentlyContinue
}
if ($dev -and (Get-Process -Name tribecode -ErrorAction SilentlyContinue)) {
  Get-Process -Name tribecode -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 1
}
Start-Process $exe
