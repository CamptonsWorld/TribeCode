"""Flint's pane (docs/HOME-AND-FLINT-PANE.md wave 1, app/ui/flintpane.js).

With the tribe look on, the desktop right panel is Flint top to bottom: his header (face, name, where he thinks), one
"Give Flint a brain" line while he has no AI, "For this screen" (three things that change with the screen), the tabs
with Flint first, and his thread and composer. Background helpers move to Agents. With the look off, the old panel.

Usage: python app/test/e2e_flint_pane.py [--shots]
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import os; os.environ.setdefault("TRIBE_FEATURES_OFF", "look")   # written for the classic look (docs/BATCH-TESTING.md)
import json, os, random, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 8060 + random.randint(0, 30)
BASE = f"http://localhost:{PORT}"
SHOTS = ROOT / "docs" / "screenshots"
TAKE = "--shots" in sys.argv


def api(path, method="GET", body=None, token=None):
    req = urllib.request.Request(BASE + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    try:
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"null")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="flint-pane-"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_TEST_TRIBE", None); env.pop("TRIBE_FEATURES_OFF", None)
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
        api("/chat/general", "POST", {"text": "Pushed the new title screen. Can someone look?"}, jen["token"])

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def page(token, q="", **ctx_opts):
                ctx = b.new_context(**ctx_opts)
                seed = json.dumps({"name": "Camp", "onboarded": True, "server": {"url": BASE, "token": token}})
                ctx.add_init_script(f"if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});")
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.goto(BASE + "/?skipIntro=1" + q)
                return ctx, pg

            ctx, pg = page(boot["token"], "&flintgreet=1", viewport={"width": 1400, "height": 900})
            pg.wait_for_function("document.documentElement.classList.contains('session-tribe')", timeout=15000)
            pg.wait_for_selector("#flint .flp-head", timeout=10000)
            # the header is the agent, and the old stack above him is gone
            assert pg.inner_text("#flint .flp-name").strip() == "Flint"
            assert pg.locator("#room-pane").is_hidden(), "the room stack steps aside"
            assert pg.locator("#cc-connect").is_hidden(), "Connect your AI isn't stacked above Flint"
            pg.wait_for_selector("#flint .flp-brain", state="visible", timeout=8000)   # no AI on this server
            # Flint first, and the default tab
            assert pg.evaluate("[...document.querySelectorAll('#flint .sc-tab')].map(t => t.textContent).join('|')") == "Flint|Tribe chat"
            assert pg.evaluate("TribeSideChat.current()") == "flint"
            assert pg.locator("#flint .fl-bar .fl-in").is_visible(), "his composer is at the bottom"
            pg.wait_for_selector("#flint .fl-thread .flg-hi", state="visible", timeout=8000)   # an empty thread says hello (flintgreet.js)
            assert pg.locator("#fl-greet").is_hidden() and not pg.locator("#flint .fl-thread .flg-chip").first.is_visible(), "one hello, and its actions are For this screen"
            # tall: he fills the panel, not a strip at the bottom
            h = pg.evaluate("document.querySelector('#flint').getBoundingClientRect().height")
            assert h > 700, f"Flint fills the panel ({h}px)"
            # For this screen: three things, and they change with the screen
            pg.wait_for_function("document.querySelectorAll('#flint .flp-row').length === 3", timeout=5000)
            on_chat = pg.inner_text("#flint .flp-for-list")
            assert "Catch me up" in on_chat, on_chat
            if TAKE: pg.wait_for_timeout(500); pg.screenshot(path=str(SHOTS / "flint-pane-chat-1400.png"))
            pg.evaluate("TribeShell.go('docs')"); pg.wait_for_function("/Write a doc/.test(document.querySelector('#flint .flp-for-list').innerText)", timeout=5000)
            pg.evaluate("TribeShell.go('home')"); pg.wait_for_function("/What should I do next/.test(document.querySelector('#flint .flp-for-list').innerText)", timeout=5000)
            if TAKE: pg.wait_for_timeout(800); pg.screenshot(path=str(SHOTS / "flint-pane-dashboard-1400.png"))
            pg.evaluate("TribeHub.open('home')"); pg.wait_for_function("/Plan my day/.test(document.querySelector('#flint .flp-for-list').innerText)", timeout=8000)
            assert "Flint has no AI yet" not in pg.inner_text("#flint .flp-for-list"), "the header already says it"
            if TAKE: pg.wait_for_timeout(800); pg.screenshot(path=str(SHOTS / "flint-pane-home-1400.png"))
            # a row does its one thing: Make a task fills Flint's box
            pg.evaluate("TribeShell.go('tasks')"); pg.wait_for_function("/Make a task/.test(document.querySelector('#flint .flp-for-list').innerText)", timeout=5000)
            pg.locator("#flint .flp-row", has_text="Make a task").click()
            pg.wait_for_function("(document.querySelector('#flint .fl-bar .fl-in') || {}).value === 'task: '", timeout=5000)
            # the section folds, and stays folded
            pg.click("#flint .flp-for-h"); assert pg.locator("#flint .flp-for-list").is_hidden()
            assert pg.evaluate("localStorage.getItem('tribecode.flintpane.forFolded')") == "true"
            pg.click("#flint .flp-for-h"); assert pg.locator("#flint .flp-for-list").is_visible()
            # Tribe chat is one tab away
            pg.click("#flint [data-sct='main']"); pg.wait_for_selector("#flint .sc-list", state="visible")
            assert "title screen" in pg.inner_text("#flint .sc-list")
            pg.click("#flint [data-sct='flint']")
            # Background helpers now live on Agents
            pg.evaluate("TribeShell.go('ws-agents')"); pg.wait_for_selector(".ofl-pane #room-helpers", state="attached", timeout=15000)
            # Hide puts the panel away, the toggle brings him back
            pg.evaluate("TribeShell.go('chat')"); pg.wait_for_timeout(300)
            pg.click("#flint .flp-hide"); pg.wait_for_function("document.body.classList.contains('panel-off')", timeout=3000)
            pg.click("#panel-toggle"); pg.wait_for_selector("#flint .flp-head", state="visible", timeout=3000)
            ctx.close()

            # phones keep the full-screen Flint: no pane
            ctx, pg = page(boot["token"], viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            pg.wait_for_function("document.documentElement.classList.contains('session-tribe')", timeout=15000); pg.wait_for_timeout(800)
            assert not pg.locator("#flint .flp-head").is_visible()
            ctx.close()

            # the look off: the old panel, no pane
            s, _ = api("/features", "POST", {"id": "look", "on": False}, boot["token"]); assert s == 200
            ctx, pg = page(boot["token"], viewport={"width": 1400, "height": 900})
            pg.wait_for_function("window.TribeApp && TribeApp.view", timeout=15000); pg.wait_for_timeout(1500)
            assert pg.locator("#flint .flp-head").count() == 0, "off: no pane"
            assert pg.locator("#room-pane").is_visible()
            ctx.close()
            b.close()
        assert not errors, errors
        print("e2e_flint_pane: OK (Flint fills the right panel, For this screen follows the screen, helpers on Agents, phones and the old look unchanged)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
