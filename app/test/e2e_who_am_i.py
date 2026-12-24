"""Who am I here? (docs/SIGN-IN-PLAIN.md, USER-JOURNEY item 9).

One sheet with four rows, each a yes or a no: you, this device, a sign-in you can use anywhere, your Tribe ID. The
host on the tribe's own computer, a friend with only this device's key (amber: one way in), the same friend once
GitHub is linked (calm: can get back in from anywhere), and a person with no tribe (a guest in this browser). The
profile menu, Flint and Ctrl K open it; its buttons open the screens that own each thing; it fits a phone.

Usage: python app/test/e2e_who_am_i.py
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import functools, http.server, json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5665 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
SPORT = 5666 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))
BASE = f"http://127.0.0.1:{PORT}"
STATIC = f"http://127.0.0.1:{SPORT}"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def api(path, method="GET", body=None, token=None):
    h = {"Content-Type": "application/json"}
    if token: h["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers=h)
    with urllib.request.urlopen(req, timeout=15) as r: return json.loads(r.read() or b"{}")


def seed(ctx, name, token, url=BASE):
    ctx.add_init_script("try { if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify(%s)); } catch (e) {}"
                        % json.dumps({"name": name, "onboarded": True, "tour": {"done": True}, "server": {"url": url, "token": token}}))


def ready(pg):
    pg.goto(BASE + "/"); pg.wait_for_function("!!(window.TribeClient && TribeClient.connected() && window.TribeWhoAmI && document.body.dataset.view === 'chat')", timeout=30000)


def sheet(pg):
    pg.evaluate("TribeWhoAmI.open()"); pg.wait_for_selector("#who #who-verdict")
    return {r["id"]: r for r in pg.evaluate("[...document.querySelectorAll('#who [data-who-row]')].map(r => ({ id: r.dataset.whoRow, yes: r.dataset.yes === '1', text: r.innerText }))")}


def ask(pg, q):
    before = pg.evaluate("TribeFlint.thread().length")
    pg.evaluate("q => TribeFlint.ask(q)", q)
    pg.wait_for_function("n => TribeFlint.thread().length >= n + 2 && TribeFlint.thread().slice(-1)[0].role !== 'me'", arg=before, timeout=20000)
    return pg.evaluate("TribeFlint.thread().slice(-1)[0]")


def serve(tmp, env):
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"],
                           stdout=open(tmp / "server.log", "a"), stderr=subprocess.STDOUT, env=env)
    for _ in range(80):
        try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
        except Exception: time.sleep(0.25)
    return srv


def main():
    tmp = Path(tempfile.mkdtemp(prefix="who-am-i-"))
    env = {**os.environ, "TRIBE_NO_DOWNLOAD": "1", "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_NO_REVEAL": "1"}
    srv = serve(tmp, env)
    st = http.server.ThreadingHTTPServer(("127.0.0.1", SPORT), functools.partial(Quiet, directory=str(ROOT / "app" / "ui")))
    threading.Thread(target=st.serve_forever, daemon=True).start()
    errs = []
    try:
        htok = api("/bootstrap", "POST", {"name": "Camp", "tribe": "Campfire"})["token"]
        code = api("/invites", "POST", {"maxUses": 1}, token=htok)["invite"]["code"]
        maya = api("/join", "POST", {"code": code, "name": "Maya"}); mtok = maya["token"]

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            # 1. the host, on the computer the tribe runs on
            ctx = b.new_context(viewport={"width": 1400, "height": 900}); seed(ctx, "Camp", htok)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e))); ready(pg)
            r = sheet(pg); assert list(r) == ["you", "device", "signin", "tribeid"], list(r)
            assert "You are Camp" in r["you"]["text"] and "the owner" in r["you"]["text"] and "Campfire" in r["you"]["text"], r["you"]
            assert r["device"]["yes"] and "runs on this computer" in r["device"]["text"], r["device"]
            assert not r["signin"]["yes"] and "Not set up" in r["signin"]["text"], r["signin"]
            assert "is-warn" in pg.get_attribute("#who-verdict", "class") and "this device only" in pg.inner_text("#who-verdict")
            assert pg.get_attribute("#who", "role") == "dialog" and "Nobody needs an account" in pg.inner_text(".who-note")
            pg.keyboard.press("Escape"); pg.wait_for_selector("#who", state="detached")
            # the profile menu has the row
            pg.click("#pf-btn"); pg.click("#pf-menu [data-act='whoami']"); pg.wait_for_selector("#who #who-verdict")
            pg.click("#who [data-who='account']"); pg.wait_for_selector("#who", state="detached")
            pg.wait_for_function("window.TribeSettings && TribeSettings.isOpen() && TribeSettings.current() === 'account'")
            pg.evaluate("TribeSettings.close()")
            # Flint answers in one line and offers the sheet; Ctrl K has it
            m = ask(pg, "am i signed in"); assert "this device only" in m["text"], m
            pg.locator("#flint button, .flint-acts button", has_text="Who am I here?").last.click(); pg.wait_for_selector("#who #who-verdict")
            pg.keyboard.press("Escape"); pg.wait_for_selector("#who", state="detached")
            assert pg.evaluate("(window.TribePaletteActions || []).flatMap(f => f()).some(a => a.label === 'Who am I here?')")
            ctx.close()

            # 2. a friend with only this device's key: one way in, and whom to ask if it is lost
            c2 = b.new_context(viewport={"width": 1300, "height": 860}); seed(c2, "Maya", mtok)
            p2 = c2.new_page(); p2.on("pageerror", lambda e: errs.append(str(e))); ready(p2)
            r = sheet(p2)
            assert "You are Maya" in r["you"]["text"] and "a builder" in r["you"]["text"], r["you"]
            assert "holds the key" in r["device"]["text"] and "Sign in on another device" in r["device"]["text"], r["device"]
            assert not r["signin"]["yes"] and "the owner of Campfire has to let you back in" in r["signin"]["text"], r["signin"]
            assert "is-warn" in p2.get_attribute("#who-verdict", "class")
            p2.click("#who [data-who='another']"); p2.wait_for_selector("#who", state="detached")
            p2.wait_for_selector('#sgn-sheet', timeout=8000)
            c2.close()

            # 3. the same friend once GitHub is linked to them: calm, and it says which
            srv.terminate(); srv.wait(timeout=10)
            mf = next((tmp / "tribe").rglob("members.json")); ms = json.loads(mf.read_text())
            for x in (ms if isinstance(ms, list) else ms.get("members", [])):
                if x.get("name") == "Maya": x["identities"] = [{"provider": "github", "id": "4242", "name": "maya-dev", "at": "2026-12-01T00:00:00.000Z"}]
            mf.write_text(json.dumps(ms)); srv = serve(tmp, env)
            c3 = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); seed(c3, "Maya", mtok)
            p3 = c3.new_page(); p3.on("pageerror", lambda e: errs.append(str(e))); ready(p3)
            r = sheet(p3)
            assert r["signin"]["yes"] and "Linked: GitHub." in r["signin"]["text"] and "any device" in r["signin"]["text"], r["signin"]
            assert "is-ok" in p3.get_attribute("#who-verdict", "class") and "from any device" in p3.inner_text("#who-verdict")
            # a phone: a bottom sheet, 44px buttons, no sideways scroll
            assert "sheet" in p3.get_attribute("#who", "class") and "This phone holds the key" in r["device"]["text"], r["device"]
            assert p3.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), "no sideways scroll at 390px"
            small = p3.evaluate("[...document.querySelectorAll('#who .btn')].filter(x => x.getBoundingClientRect().height < 44).map(x => x.textContent)")
            assert not small, "44px targets: %s" % small
            c3.close()

            # 4. no tribe: a guest in this browser, and the way to a tribe
            sc = b.new_context(viewport={"width": 1280, "height": 860}); sp = sc.new_page(); sp.on("pageerror", lambda e: errs.append(str(e)))
            sp.goto(STATIC + "/index.html"); sp.wait_for_function("!!(window.TribeOffline && window.TribeWhoAmI)", timeout=30000)
            sp.evaluate("TribeOffline.start('solo')"); sp.wait_for_function("!!(window.TribeProjects && TribeProjects.list().length === 1)", timeout=20000)
            r = sheet(sp)
            assert "only in this browser" in r["you"]["text"] and not r["device"]["yes"] and not r["signin"]["yes"], r
            assert "guest in this browser" in sp.inner_text("#who-verdict") and "is-warn" in sp.get_attribute("#who-verdict", "class")
            sp.click("#who [data-who='start']"); sp.wait_for_selector("#who", state="detached")
            sp.wait_for_function("[...document.querySelectorAll('h3')].some(h => /Where should it be kept/.test(h.textContent))", timeout=8000)
            sc.close(); b.close()
        assert not errs, "page errors: %s" % errs[:3]
        print("e2e_who_am_i: OK (the host, a friend with one way in, the same friend with GitHub linked on a phone, a guest in the browser, the profile menu, Flint, Ctrl K)")
    finally:
        srv.terminate(); st.shutdown(); shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    try: main()
    except AssertionError as e:
        print("e2e_who_am_i: FAIL:", e); sys.exit(1)
