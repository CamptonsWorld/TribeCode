"""The Test look for every tribe (docs/TEST-TO-REAL-APP.md step 3, row 1, 2 and 9; server/sessionfeatures.js 'look').

A normal tribe (no TRIBE_TEST_TRIBE) now looks and opens like the UCPS Test version: the host lands on Messages with the
bar and a "Tribe" panel; a friend who just joined sees the four-panel guide once on their phone, then the tabs at the
bottom. With the host's switch off, the tribe looks as it did before.

Usage: python app/test/e2e_tribe_look.py
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, random, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 7960 + random.randint(0, 30)
BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"


def api(path, method="GET", body=None, token=None):
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"null")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-look-"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_TEST_TRIBE", None)
    log = open(tmp / "server.log", "w+")
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=log, stderr=subprocess.STDOUT, env=env)
    errors = []
    try:
        for _ in range(80):
            try:
                if api("/health")[0] == 200: break
            except Exception: pass
            time.sleep(0.25)
        s, boot = api("/bootstrap", "POST", {"name": "Camp"}); assert s == 200, boot
        s, inv = api("/invites", "POST", {}, boot["token"]); assert s == 200, inv
        s, jen = api("/join", "POST", {"code": inv["invite"]["code"], "name": "Jen"}); assert s == 200, jen
        s, f = api("/features", token=boot["token"]); assert {x["id"]: x["on"] for x in f["features"]}["look"] is True, f

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def page(name, token, **ctx_opts):
                ctx = b.new_context(**ctx_opts)
                seed = json.dumps({"name": name, "onboarded": True, "server": {"url": BASE, "token": token}})
                ctx.add_init_script(f"if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});")
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
                pg.goto(BASE + "/?skipIntro=1")
                return ctx, pg

            # the host: lands on Messages, the bar, and a Tribe panel (not "Session")
            ctx, pg = page("Camp", boot["token"], viewport={"width": 1400, "height": 900})
            pg.wait_for_function("document.documentElement.classList.contains('session-tribe')", timeout=15000)
            pg.wait_for_function("window.TribeApp && TribeApp.view && TribeApp.view() === 'chat'", timeout=10000)
            assert pg.locator(".ssn-guide").count() == 0, "the host isn't a newcomer: no guide"
            pg.wait_for_timeout(600); pg.screenshot(path=str(SHOTS / "tribe-look-host-1400.png"))
            pg.evaluate("TribeSession.panel()"); pg.wait_for_selector(".ssn-panel h2")
            assert pg.inner_text(".ssn-panel h2").strip() == "Tribe", pg.inner_text(".ssn-panel h2")
            pg.wait_for_timeout(300); pg.screenshot(path=str(SHOTS / "tribe-look-panel-1400.png"))
            ctx.close()

            # a friend who just joined, on a phone: the guide once, then Messages and the tabs at the bottom
            ctx, pg = page("Jen", jen["token"], viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            pg.wait_for_selector(".ssn-guide", timeout=15000)
            assert "Welcome to" in pg.inner_text(".ssn-guide")
            assert "@nova" not in pg.content() and "@lumina" not in pg.content(), "UCPS's agents stay UCPS's"
            pg.wait_for_timeout(300); pg.screenshot(path=str(SHOTS / "tribe-look-guide-390.png"))
            pg.click(".ssn-guide [data-g='skip']")
            pg.wait_for_selector("#ssn-tabs", state="visible", timeout=5000)
            pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / "tribe-look-chat-390.png"))
            ctx.close()

            # the host turns it off: the tribe looks as before
            s, _ = api("/features", "POST", {"id": "look", "on": False}, boot["token"]); assert s == 200
            ctx, pg = page("Jen", jen["token"], viewport={"width": 1400, "height": 900})
            pg.wait_for_function("window.TribeApp && TribeApp.view", timeout=15000); pg.wait_for_timeout(1500)
            assert not pg.evaluate("document.documentElement.classList.contains('session-tribe')"), "off: the old look"
            ctx.close()
            b.close()
        assert not errors, errors
        print("e2e_tribe_look: OK (host on Messages with a Tribe panel, a newcomer's guide and phone tabs, off goes back)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
