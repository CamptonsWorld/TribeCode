"""The Ctrl K palette (feat/editor-keys, docs/EDITOR-UPGRADE.md): initials find a command with the matched letters marked,
the row you ran comes first next time, and Ctrl Shift P opens straight into commands ("> "), with no people or docs."""
import json, os, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5390 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
errors = []

def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    r = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")

def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-pal-", dir="/tmp"))
    env = {**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try:
                if api("/health")[0] == 200: break
            except Exception: pass
            time.sleep(0.25)
        host = api("/bootstrap", "POST", {"name": "Camp"})[1]["token"]
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            pg = b.new_page(viewport={"width": 1400, "height": 900}); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name: 'Camp', onboarded: true, tour: {{done: true}}, server: {{url: '{BASE}', token: '{host}'}}}})) }} catch (e) {{}}")
            pg.goto(BASE + "/?skipIntro=1"); pg.wait_for_function("window.TribeClient && TribeClient.connected() && window.TribePaletteCore", timeout=15000)
            first = lambda: pg.inner_text("#pal-list .pal-item >> nth=0 >> .l")
            # initials, marked
            pg.keyboard.press("Control+k"); pg.wait_for_selector("#palette:not(.hidden)"); pg.keyboard.type("nt"); pg.wait_for_timeout(250)
            assert first() == "New task", first()
            if os.environ.get("TRIBE_SHOTS") == "1": pg.screenshot(path=str(tmp / "palette.png"))
            assert pg.inner_html("#pal-list .pal-item >> nth=0 >> .l") == "<mark>N</mark>ew <mark>t</mark>ask", pg.inner_html("#pal-list .pal-item >> nth=0 >> .l")
            pg.keyboard.press("Escape")
            # run a row, then it comes first on an empty palette
            pg.keyboard.press("Control+k"); pg.keyboard.type("report a bug"); pg.wait_for_timeout(250); assert first() == "Report a bug", first()
            pg.evaluate("TribeBugs.capture = () => { window.__bug = 1 }"); pg.keyboard.press("Enter"); pg.wait_for_function("window.__bug === 1", timeout=5000)
            pg.keyboard.press("Control+k"); pg.wait_for_timeout(400); assert first() == "Report a bug", first(); pg.keyboard.press("Escape")
            # Ctrl Shift P: commands only
            pg.keyboard.press("Control+Shift+P"); pg.wait_for_selector("#palette:not(.hidden)")
            assert pg.input_value("#pal-input") == "> ", pg.input_value("#pal-input")
            pg.keyboard.type("camp"); pg.wait_for_timeout(400)
            kinds = pg.eval_on_selector_all("#pal-list .pal-item .k", "els => els.map(e => e.textContent)")
            assert "Person" not in kinds and "Message" not in kinds, kinds
            pg.keyboard.press("Escape")
            b.close()
        assert not [e for e in errors if "ResizeObserver" not in e], errors
        print("ok e2e_palette_match")
    finally:
        srv.terminate()

if __name__ == "__main__":
    main()
