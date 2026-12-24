"""Clicking into a tribe doesn't jump (fix/tribe-jump).

The app opens on Home at every launch (app.js), and the Test look opens every tribe on Messages (session.js). Both ran
one after the other, so a launch showed the project dashboard, then Home, then Messages, and a tribe clicked on Home in
that first second was pulled over to Messages. Now:
  * once the person clicks, taps or types, nothing moves the screen for them;
  * a launch opens straight on Messages, no Home first: the page from the tribe's server says which look it has
    (docs/FIRST-VISIT.md), and a page that doesn't, like the desktop app's, goes by the last time.

Usage: python app/test/e2e_tribe_jump.py
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, random, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7990 + random.randint(0, 30)
BASE = f"http://localhost:{PORT}"
CHROME = os.environ.get("TRIBE_CHROME", "/usr/bin/google-chrome")

# Records every change of screen (body[data-view]) and address, so a jump shows up even when it is quick.
TRACE = """
  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });   // the real app's launch path (Home first)
  window.__trace = []; let lv = '', lh = '';
  setInterval(() => { const v = (document.body && document.body.dataset.view) || '', h = location.hash; if (v !== lv || h !== lh) { window.__trace.push(v); lv = v; lh = h; } }, 15);
"""
# A page that doesn't say which look the tribe has, like the desktop app's: the line that says it goes before any script runs.
UNSAID = """new MutationObserver(() => { const m = document.querySelector('meta[name="tribe-look"]'); if (m) m.name = 'nothing'; }).observe(document, { childList: true, subtree: true });"""


def api(path, method="GET", body=None, token=None):
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=10) as r: return json.loads(r.read() or b"null")


def until(pg, js, timeout=15, what=""):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if pg.evaluate(js): return
        except Exception: pass
        time.sleep(0.05)
    raise AssertionError(f"timed out: {what or js}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-jump-"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_TEST_TRIBE", None)
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "server.log", "w"), stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.25)
        token = api("/bootstrap", "POST", {"name": "Camp"})["token"]
        second = api("/projects", "POST", {"name": "Second One"}, token)["project"]["id"]
        seed = json.dumps({"name": "Camp", "onboarded": True, "server": {"url": BASE, "token": token}, "tour": {"done": True}})
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME if Path(CHROME).exists() else None, args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900})
            ctx.add_init_script(TRACE + f"""try {{ if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});
              localStorage.setItem('tribecode.personalized', '1'); localStorage.setItem('tribecode.flint.tour', 'done'); localStorage.setItem('tribecode.firstrun.done', '1'); }} catch (e) {{}}""")
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))

            # 1. first launch: the page says the tribe has the Test look, so it opens on Messages, never Home or the dashboard first
            pg.goto(BASE + "/?skipIntro=1")
            until(pg, "window.TribeApp && TribeApp.view() === 'chat' && window.TribeClient && TribeClient.connected()", 20, "the first launch opens on Messages")
            pg.wait_for_timeout(2500)
            tr = [v for v in pg.evaluate("window.__trace") if v]
            assert tr and set(tr) == {"chat"}, f"a first launch opens on Messages with no jump: {tr}"

            # 2. a relaunch: straight to Messages, never Home or the dashboard first
            pg.evaluate("sessionStorage.clear()"); pg.reload()
            until(pg, "window.TribeClient && TribeClient.connected()", 20, "connects again")
            pg.wait_for_timeout(2500)
            tr = [v for v in pg.evaluate("window.__trace") if v]
            assert tr and set(tr) == {"chat"}, f"a relaunch opens on Messages with no jump: {tr}"

            # 3. a first launch that starts on Home, because the page doesn't say which look the tribe has (the desktop app's
            #    page): a tribe clicked straight away keeps its dashboard, nothing pulls it to Messages
            ctx2 = b.new_context(viewport={"width": 1400, "height": 900})
            ctx2.add_init_script(UNSAID)
            ctx2.add_init_script(TRACE + f"""try {{ localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});
              localStorage.setItem('tribecode.personalized', '1'); localStorage.setItem('tribecode.flint.tour', 'done'); localStorage.setItem('tribecode.firstrun.done', '1'); }} catch (e) {{}}""")
            pg2 = ctx2.new_page(); pg2.on("pageerror", lambda e: errors.append(str(e)))
            pg2.goto(BASE + "/?skipIntro=1")
            until(pg2, f"window.TribeApp && TribeApp.view() === 'hub' && !!document.querySelector(\"#pj-rail [data-pj-open='{second}']\")", 20, "Home with the tribes")
            pg2.locator(f"#pj-rail [data-pj-open='{second}']").first.click(force=True)
            until(pg2, f"TribeProjects.current() === '{second}' && TribeApp.view() === 'home'", 10, "the clicked tribe's dashboard")
            pg2.evaluate("window.__trace = []"); pg2.wait_for_timeout(3000)
            assert pg2.evaluate("TribeApp.view()") == "home" and "chat" not in pg2.evaluate("window.__trace"), pg2.evaluate("window.__trace")

            # 4. and Home stays Home: the logo, then a few seconds, no jump
            pg2.locator("#rail-logo").click(force=True)
            until(pg2, "TribeApp.view() === 'hub'", 5, "back on Home")
            pg2.evaluate("window.__trace = []"); pg2.wait_for_timeout(2500)
            assert [v for v in pg2.evaluate("window.__trace") if v] == [], pg2.evaluate("window.__trace")
            b.close()
        assert not errors, errors
        print("e2e_tribe_jump: OK (a launch opens on Messages with no jump; a tribe clicked on Home stays put; Home stays Home)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
