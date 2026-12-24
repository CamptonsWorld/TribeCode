"""The released Windows app, installed like a person would: can it put a tribe on this computer? And which releases can."""
import base64, io, json, os, subprocess, sys, time, urllib.request
from pathlib import Path
T0 = time.time()
def say(*x): print(f"[{time.time() - T0:4.0f}s] FACT |", *[v if isinstance(v, str) else json.dumps(v, ensure_ascii=False) for v in x], flush=True)
def get(url):
    try: return json.loads(urllib.request.urlopen(url, timeout=2).read())
    except Exception as e: return None
def service(exe, ui, port, what):
    """the background service alone, with its folder named the two ways"""
    d = Path(os.environ["RUNNER_TEMP"]) / f"t{port}"
    p = subprocess.Popen([str(exe), "--port", str(port), "--dir", str(d), "--ui", ui], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.PIPE)
    ok = None
    for _ in range(40):
        ok = get(f"http://localhost:{port}/api/health")
        if ok or p.poll() is not None: break
        time.sleep(.25)
    p.kill(); out = p.stdout.read().decode("utf-8", "replace")
    say(what, "ANSWERS" if ok else "DOES NOT START", "" if ok else out.strip().split("\n")[0][:200])
mode = sys.argv[1]
if mode == "service":
    port = 4800
    for folder in sys.argv[2:]:
        r = Path(folder).resolve(); exe = r / "tribecode-server.exe"; port += 2
        service(exe, str(r / "ui"), port, f"{r.name}: its service, folder named D:\\…"); service(exe, "\\\\?\\" + str(r / "ui"), port + 1, f"{r.name}: its service, folder named \\\\?\\D:\\… (as the app does)")
else:
    from playwright.sync_api import sync_playwright
    import threading
    exe = sys.argv[2]; name = sys.argv[3]; seen = []
    def watch():   # how the app calls its service: the command line, seen from outside
        q = subprocess.Popen(["powershell", "-NoProfile", "-Command", "while ($true) { Get-CimInstance Win32_Process -Filter \"Name='tribecode-server.exe'\" | ForEach-Object { $_.CommandLine }; Start-Sleep -Milliseconds 150 }"], stdout=subprocess.PIPE, text=True)
        for l in q.stdout:
            if l.strip() and l.strip() not in seen: seen.append(l.strip()); say(name, "the app starts its service like this:", l.strip())
    threading.Thread(target=watch, daemon=True).start(); time.sleep(3)
    import winreg
    k = winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments"); winreg.SetValueEx(k, os.path.basename(exe), 0, winreg.REG_SZ, "--remote-debugging-port=9222 --remote-allow-origins=*")
    p = subprocess.Popen([exe], env={**os.environ, "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS": "--remote-debugging-port=9222 --remote-allow-origins=*"})
    def screen(n):
        from PIL import ImageGrab
        i = ImageGrab.grab(); i.thumbnail((1280, 1280)); f = io.BytesIO(); i.convert("RGB").save(f, "JPEG", quality=60); print(f"PIC {n}.jpg {base64.b64encode(f.getvalue()).decode()}", flush=True)
    with sync_playwright() as pw:
        b = None; err = ""
        for _ in range(30):
            try: b = pw.chromium.connect_over_cdp("http://127.0.0.1:9222"); break
            except Exception as e: err = str(e)[:300]; time.sleep(1)
        screen(name + " opened")
        if not b:
            say("no way in:", err, "port:", subprocess.run("netstat -ano | findstr 9222", shell=True, capture_output=True, text=True).stdout[:300])
            say("web view:", subprocess.run(["powershell", "-NoProfile", "-Command", "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'webview2|tribecode' } | ForEach-Object { $_.Name + ' ' + $_.CommandLine.Substring(0, [Math]::Min(500, $_.CommandLine.Length)) }"], capture_output=True, text=True).stdout[:2500])
            p.kill(); sys.exit(0)
        pg = [x for c in b.contexts for x in c.pages][0]; pg.set_default_timeout(100000)
        for _ in range(120):
            try:
                if pg.evaluate("!!(window.TribeApp && window.TribeClient && TribeApp.hostHere)"): break
            except Exception: pass
            time.sleep(.5)
        say(name, "opened:", pg.evaluate("[document.title, (document.querySelector('meta[name=tribe-build]') || {}).content, (document.body.innerText || '').slice(0, 160)]"))
        pg.evaluate("() => { const k = 'tribecode.settings.v1', s = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...s, name: 'Sam', onboarded: true, tour: { done: true } })); }")
        t = time.time(); r = pg.evaluate("async () => { try { return await TribeApp.hostHere({ quiet: true }); } catch (e) { return String(e); } }")
        say(name, "putting a tribe on this computer:", r, f"{time.time() - t:.0f} s"); say(name, "the service's own words:", pg.evaluate("async () => (await __TAURI__.core.invoke('host_log').catch(String))"))
        time.sleep(1); screen(name + " after")
    subprocess.run(["taskkill", "/F", "/IM", "tribecode-server.exe"], capture_output=True); p.kill(); os._exit(0)
