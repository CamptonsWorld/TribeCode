"""Never blame antivirus for nothing (fix/host-blocked).

The desktop app showing the Working version (a page served by the TribeCode server on :4848) said "Your computer blocked
TribeCode's background service. This is usually antivirus." when a tribe was put on this computer. Nothing was blocked:
a page from a server can't call the app's own commands (Tauri refuses host_start from a remote page), and every failure
to launch read as antivirus.

A. The desktop window showing a page served by a real TribeCode server (window.__TAURI__ stubbed the way Tauri answers a
   remote page: "Command host_start not allowed by ACL"): a first version, then "Put this tribe online", lands the tribe
   on the server that serves the page, host_start is never called and no failure screen shows.
B. hostProblem() words: "blocked" only when Windows itself refused to run the program; a missing file, a remote page,
   no free spot and a crash each get their own words, and no antivirus guess is left in the raw text.
Usage: python app/test/e2e_host_blocked.py
"""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
UI = ROOT / "app" / "ui"
OFF = int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
PORT = 5951 + OFF; SRV = f"http://localhost:{PORT}"
errors = []

STUB = """
  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
  window.__TAURI_INTERNALS__ = {}; window.__inv = [];
  window.__TAURI__ = { core: { invoke: async (c) => { window.__inv.push(c); throw 'Command ' + c + ' not allowed by ACL'; } },
    app: { getVersion: async () => '0.0.0' }, path: { homeDir: async () => '/home/tester' },
    window: { getCurrentWindow: () => ({ close: async () => {}, minimize: async () => {}, toggleMaximize: async () => {} }) },
    event: { listen: async () => () => {} }, shell: { open: async () => {} } };
  try { localStorage.setItem('tribecode.personalized', '1'); localStorage.setItem('tribecode.flint.tour', 'done'); localStorage.setItem('tribecode.firstrun.done', '1'); } catch (e) {}
"""

def until(pg, js, timeout=25, what=""):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if pg.evaluate(js): return
        except Exception: pass
        time.sleep(0.25)
    raise AssertionError("timed out waiting for " + (what or js))

def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-hostblocked-"))
    # the scripts are checked one by one (?v=), the way the desktop app loads app/ui; bundles are server/shellbundle.js's
    env = {**os.environ, "TRIBE_NO_BUNDLE": "1", "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ui", str(UI), "--ollama", "http://localhost:9", "--exit-with-parent"],
                           stdin=subprocess.PIPE, stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try: urllib.request.urlopen(SRV + "/api/health", timeout=1); break
            except Exception: time.sleep(0.25)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else "/opt/pw-browsers/chromium"), args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1440, "height": 900}); ctx.add_init_script(STUB)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(SRV + "/?screenintro=0"); until(pg, "!!document.querySelector('#hub-idea')", 40, "Home on the Working page")
            assert pg.evaluate("TribeHost.isDesktop")

            # B. the words
            kind = lambda raw: pg.evaluate("r => TribeApp.hostProblem(r).kind", raw)
            assert kind("The tribe server could not be launched.\n\nCommand host_start not allowed by ACL") == "window"
            assert kind("The tribe server could not be launched.\n\ncould not start the tribe server: The system cannot find the file specified. (os error 2)") == "missing"
            assert kind("The tribe server could not be launched.\n\ncould not start the tribe server: Access is denied. (os error 5)") == "blocked"
            assert kind("The tribe server could not be launched.\n\ncould not start the tribe server: Operation did not complete successfully because the file contains a virus or potentially unwanted software. (os error 225)") == "blocked"
            assert kind("The tribe server could not be launched.\n\nno free port near 4747 on this computer") == "busy"
            assert kind("The tribe server did not start. It printed nothing.") == "crash"
            assert kind("The tribe server could not be launched.\n\nsomething new") == "crash", "an unknown launch failure is not antivirus"
            w = pg.evaluate("TribeApp.hostProblem('Access is denied. (os error 5)')")
            assert "Protection history" in w["tryThis"] and "usually antivirus" not in w["tryThis"], w

            # A. a first version, then put it on this computer: the server serving the page takes it
            pg.fill("#hub-idea", "An app that tracks our habits"); pg.click("#hub-idea-go")
            until(pg, "!!document.querySelector('#fpv .fpv-acts')", 40, "the first version")
            pg.evaluate("TribeApp.show('home')")   # looked for and pressed in one go: the dashboard draws itself again meanwhile
            until(pg, "(() => { const b = document.querySelector('#sc-online'); if (b) b.click(); return !!b; })()", 20, "Sharing and backup")
            pg.wait_for_timeout(500)
            if pg.evaluate("!!document.querySelector('[data-where=\"computer\"], #su-pick-computer')"):
                pg.evaluate("document.querySelector('[data-where=\"computer\"], #su-pick-computer').click()")
            until(pg, "!!(window.TribeClient && TribeClient.connected() && TribeClient.state().tribe) || !!document.querySelector('#su-fail')", 90, "the tribe, or a failure")
            assert not pg.evaluate("!!document.querySelector('#su-fail')"), pg.evaluate("(document.querySelector('#su-fail') || {}).textContent")
            assert "host_start" not in pg.evaluate("window.__inv"), ("the bundled server is never started from a served page", pg.evaluate("window.__inv"))
            h = json.loads(urllib.request.urlopen(SRV + "/api/health", timeout=3).read())
            assert h["members"] >= 1, h
            b.close()
    finally:
        srv.kill()
    assert not errors, errors
    print("host blocked: OK")

if __name__ == "__main__":
    main()
