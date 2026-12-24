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
    exe = sys.argv[2]; name = sys.argv[3]
    p = subprocess.Popen([exe], env={**os.environ, "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS": "--remote-debugging-port=9222 --remote-allow-origins=*"})
    with sync_playwright() as pw:
        b = None
        for _ in range(80):
            try: b = pw.chromium.connect_over_cdp("http://127.0.0.1:9222"); break
            except Exception: time.sleep(.5)
        pg = [x for c in b.contexts for x in c.pages][0]; pg.set_default_timeout(100000)
        pg.wait_for_function("!!(window.TribeApp && window.TribeClient && window.TribeStore)") if False else None
        for _ in range(120):
            try:
                if pg.evaluate("!!(window.TribeApp && window.TribeClient && TribeApp.hostHere)"): break
            except Exception: pass
            time.sleep(.5)
        say(name, "opened:", pg.evaluate("[document.title, (document.querySelector('meta[name=tribe-build]') || {}).content, (document.body.innerText || '').slice(0, 160)]"))
        pg.evaluate("() => { const k = 'tribecode.settings.v1', s = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...s, name: 'Sam', onboarded: true, tour: { done: true } })); }")
        t = time.time(); r = pg.evaluate("async () => { try { return await TribeApp.hostHere({ quiet: true }); } catch (e) { return String(e); } }")
        say(name, "putting a tribe on this computer:", r, f"{time.time() - t:.0f} s"); say(name, "the service's own words:", pg.evaluate("async () => (await __TAURI__.core.invoke('host_log').catch(String))"))
        time.sleep(1); shot = pg.screenshot(type="jpeg", quality=60)
        print(f"PIC {name}.jpg {base64.b64encode(shot).decode()}", flush=True)
    subprocess.run(["taskkill", "/F", "/IM", "tribecode-server.exe"], capture_output=True); p.kill()
