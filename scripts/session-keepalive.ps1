# Keeps a session link's tribe always on, on a Windows PC (docs/SESSION-LINKS.md; first made for the UCPS session, 2026-12-11).
# Every 60 s: the tribe server, the host's Claude helper (scripts/claude-helper.js) and, only when there is no permanent
# address, a Cloudflare quick tunnel are restarted if any of them stopped; LINK.txt (when given) is updated when a link
# changes. While it runs, Windows is told not to sleep (closing the lid still can).
#
#   powershell -ExecutionPolicy Bypass -File scripts\session-keepalive.ps1 -Folder "C:\Users\you\Desktop\My App" `
#     [-Port 4970] [-PublicUrl https://pc.tailnet.ts.net] [-Link "C:\...\LINK.txt"] [-Log "C:\...\keep-alive.log"]
#
# With -PublicUrl (a Tailscale Funnel or your own domain) the old Cloudflare quick tunnel is never started: a quick
# tunnel's address changes on every restart, which broke friends' links (2026-12-12). Stop it: end the task or close the window.
param(
  [Parameter(Mandatory = $true)][string]$Folder,
  [int]$Port = 4970,
  [string]$PublicUrl = $env:TRIBE_PUBLIC_URL,
  [string]$Link = '',
  [string]$Log = '',
  [string]$Cloudflared = (Join-Path $env:USERPROFILE '.tribecode\bin\cloudflared.exe')
)
$ErrorActionPreference = 'Continue'
$Code  = Split-Path -Parent $PSScriptRoot
if (-not $Log) { $Log = Join-Path $env:TEMP "tribe-keepalive-$Port.log" }
$CfLog = Join-Path $env:TEMP "cf-$Port.log"
if ($PublicUrl) { $env:TRIBE_PUBLIC_URL = $PublicUrl }

Add-Type -Namespace Win -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
function Write-KeepLog($m) { "$(Get-Date -Format s)  $m" | Add-Content -Path $Log -Encoding utf8 }
function Test-Server { try { (Invoke-WebRequest "http://localhost:$Port/api/health" -Headers @{ 'x-tribe-ping' = '1' } -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200 } catch { $false } }
function Get-NodeProcs($pattern) { Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like $pattern } }
function Set-LinkText($pattern, $value) {
  if (-not $Link -or -not (Test-Path $Link)) { return }
  $c = Get-Content $Link -Raw; $n = [regex]::Replace($c, $pattern, $value)
  if ($n -ne $c) { Set-Content $Link $n -Encoding utf8 -NoNewline }
}

Write-KeepLog "keep-alive started (port $Port$(if ($PublicUrl) { ", $PublicUrl" } else { ', quick tunnel' }))"
while ($true) {
  [void][Win.Power]::SetThreadExecutionState(0x80000001)   # ES_CONTINUOUS | ES_SYSTEM_REQUIRED: no idle sleep
  try {
    if (-not (Test-Server)) {
      Write-KeepLog 'server down: starting it'
      $out = & node "$Code\scripts\session-link.js" start $Folder --port $Port --detach 2>&1 | Out-String
      $m = [regex]::Match($out, 'localhost:\d+/m/([^/\s]+)/')
      if ($m.Success) { Set-LinkText '(?<=/m/)[A-Za-z0-9_-]{30,}(?=/)' $m.Groups[1].Value; Write-KeepLog 'server up, host link updated' }
      Get-NodeProcs '*claude-helper*' | Where-Object { $_.CommandLine -like "*--port*$Port*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }   # it rejoins with the new key
    }
    if (-not (Get-NodeProcs '*claude-helper*' | Where-Object { $_.CommandLine -like "*--port*$Port*" })) {
      Write-KeepLog 'helper down: starting it'
      Start-Process node -ArgumentList 'scripts/claude-helper.js', '--port', $Port -WorkingDirectory $Code -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $env:TEMP "ch-keep-$Port.txt") -RedirectStandardError (Join-Path $env:TEMP "ch-keep-$Port-err.txt")
    }
    if (-not $PublicUrl -and (Test-Path $Cloudflared)) {   # no permanent address: keep a quick tunnel up (its address changes on restart)
      $cf = Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Where-Object { $_.CommandLine -like "*localhost:$Port*--logfile*" }   # ours; the server runs its own (no --logfile)
      if (-not $cf) {
        Write-KeepLog 'join tunnel down: starting a new one'
        Remove-Item $CfLog -ErrorAction SilentlyContinue
        Start-Process $Cloudflared -ArgumentList 'tunnel', '--url', "http://localhost:$Port", '--logfile', $CfLog -WindowStyle Hidden
        $u = $null
        for ($i = 0; $i -lt 40; $i++) { Start-Sleep 1; $u = Select-String -Path $CfLog -Pattern 'https://([a-z0-9-]+)\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($u) { break } }
        if ($u) { $sub = $u.Matches[0].Groups[1].Value; Set-LinkText '(?<=https://)[a-z0-9-]+(?=\.trycloudflare\.com)' $sub; Write-KeepLog "new tunnel: https://$sub.trycloudflare.com" }
      }
    }
  } catch { Write-KeepLog "error: $($_.Exception.Message)" }
  Start-Sleep 60
}
