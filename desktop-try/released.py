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
    def screen(n):
        from PIL import ImageGrab
        i = ImageGrab.grab(); i.thumbnail((1280, 1280)); f = io.BytesIO(); i.convert("RGB").save(f, "JPEG", quality=60); print(f"PIC {n}.jpg {base64.b64encode(f.getvalue()).decode()}", flush=True)
    p = subprocess.Popen([exe]); time.sleep(14); screen(name + " 1 opened")
    subprocess.Popen([exe, "tribecode://invite"]); t = time.time(); up = None; shot = 0   # "Invite a friend" from the desktop: the app puts the tribe on this computer and copies its link
    while time.time() - t < 100 and not up:
        for port in range(4747, 4751):
            try: up = (port, urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=2).read().decode()[:300]); break
            except Exception: pass
        if time.time() - t > (38, 50, 75, 999)[shot]: shot += 1; screen(f"{name} {shot + 1} after {int(time.time() - t)} s")
        time.sleep(.5)
    say(name, "a tribe on this computer:", f"ANSWERS after {time.time() - t:.0f} s {up}" if up else "NONE after 100 s"); time.sleep(2); screen(name + " 9 end")
    subprocess.run(["taskkill", "/F", "/IM", "tribecode-server.exe"], capture_output=True); p.kill(); os._exit(0)
