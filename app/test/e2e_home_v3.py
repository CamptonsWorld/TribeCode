"""Home, wave 2 (docs/HOME-AND-FLINT-PANE.md, app/ui/homeplus.js, homehub.js, server/hubtasks.js).

Your Home shows: Right now, Your tasks (yours across projects, a tick finishes one with Undo, the count nobody has taken),
Messages, Your agent's room (Bring your AI with none; with one: its state, Talk to it opens its tab beside Flint), Your
projects with who is here now. Tasks are listed once: Right now keeps only late ones, Today only meetings and events.

Usage: python app/test/e2e_home_v3.py [--shots]
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, random, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 8110 + random.randint(0, 30)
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
    tmp = Path(tempfile.mkdtemp(prefix="home-v3-"))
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
        s, mem = api("/members", token=boot["token"]); camp = next(m for m in mem["members"] if m["name"] == "Camp")["id"]
        api("/chat/general", "POST", {"text": "@Camp can you check the jump sound?"}, jen["token"])
        ids = {}
        for title, status in [("Fix the jump sound", "doing"), ("Add a pause menu", "backlog"), ("Write the about page", "backlog")]:
            s, r = api("/tasks", "POST", {"title": title, "status": status}, boot["token"]); assert s == 200, r; ids[title] = r["task"]["id"]
        for title in ("Fix the jump sound", "Add a pause menu"):
            s, r = api("/tasks/" + ids[title], "PATCH", {"assignee": camp, "due": "2099-01-02"}, boot["token"]); assert s == 200, r
        s, ht = api("/hub/tasks", token=boot["token"]); assert s == 200, ht
        assert [x["title"] for x in ht["mine"]] == ["Fix the jump sound", "Add a pause menu"] and ht["open"] == 1, ht

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def page(name, token, **ctx_opts):
                ctx = b.new_context(**ctx_opts)
                seed = json.dumps({"name": name, "onboarded": True, "server": {"url": BASE, "token": token}})
                ctx.add_init_script(f"if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});")
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
                pg.goto(BASE + "/?skipIntro=1")
                return ctx, pg

            jctx, jpg = page("Jen", jen["token"], viewport={"width": 1200, "height": 800})   # Jen is here, so Camp's project shows her face
            jpg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=15000)

            ctx, pg = page("Camp", boot["token"], viewport={"width": 1400, "height": 900})
            pg.wait_for_function("window.TribeHub && window.TribeHomePlus && TribeClient.connected()", timeout=15000)
            pg.wait_for_function("document.body.dataset.view === 'chat'", timeout=10000)   # the Test look lands on Messages first
            pg.evaluate("TribeHub.open('home')")
            pg.wait_for_selector("#hp-tasks .hp-task", timeout=10000)
            rows = pg.locator("#hp-tasks .hp-tx b").all_text_contents()
            assert rows == ["Fix the jump sound", "Add a pause menu"], rows
            assert "Doing" in pg.inner_text("#hp-tasks .hp-task >> nth=0")
            assert "1 open task nobody has taken" in pg.inner_text("#hp-tasks"), pg.inner_text("#hp-tasks")
            # listed once: not again in Right now (they're not late) or Today
            assert "Add a pause menu" not in pg.inner_text("#dash-root"), "tasks live in Your tasks only"
            # the agent's room with none: one line and Bring your AI
            pg.wait_for_selector("#hp-room #hp-bring", timeout=8000)
            # who is here now on the project
            pg.wait_for_selector("#hh-prev .hh-here .hh-here-f", timeout=10000)
            assert "Jen" in pg.get_attribute("#hh-prev .hh-here", "aria-label")
            # Messages are there too
            pg.wait_for_selector("#hh-msgs .hh-row", timeout=8000)
            if TAKE: pg.evaluate("document.querySelector('#hp-tasks').scrollIntoView({block:'center'})"); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOTS / "home-v3-tasks-1400.png"))
            # tick: done, gone from the list, Undo brings it back
            pg.locator("#hp-tasks .hp-task", has_text="Add a pause menu").locator(".hp-tick").click()
            pg.wait_for_function("!/Add a pause menu/.test(document.querySelector('#hp-tasks').innerText)", timeout=6000)
            s, all_ = api("/tasks", token=boot["token"]); assert next(t for t in all_["tasks"] if t["id"] == ids["Add a pause menu"])["status"] == "done"
            pg.locator(".toast button", has_text="Undo").first.click()
            pg.wait_for_function("/Add a pause menu/.test(document.querySelector('#hp-tasks').innerText)", timeout=8000)
            # an agent of your own gets its room
            s, pet = api("/pets", "POST", {"name": "Pip", "personality": "playful"}, boot["token"]); assert s == 200, pet
            pg.wait_for_selector("#hp-room #hp-talk", timeout=10000)
            assert "Pip" in pg.inner_text("#hp-room")
            pg.wait_for_timeout(800)
            assert "Pip" not in (pg.inner_text("#dash-ai") if pg.locator("#dash-ai").count() else ""), "your own helper isn't listed twice"
            if TAKE: pg.evaluate("document.querySelector('#hp-room').scrollIntoView({block:'center'})"); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOTS / "home-v3-helper-1400.png"))
            pg.click("#hp-talk")
            pg.wait_for_function("window.TribeSideChat && TribeSideChat.current() === 'ai'", timeout=5000)
            ctx.close()

            # the phone: the same sections, one column
            ctx, pg = page("Camp", boot["token"], viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            pg.wait_for_function("window.TribeHub && TribeClient.connected() && TribeApp.view() === 'chat'", timeout=15000)   # Messages, the app's own first page: it opens as long as nobody has clicked
            pg.evaluate("TribeHub.open('home')"); pg.wait_for_selector("#hp-tasks .hp-task", timeout=10000)
            wide = pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"); assert wide, "no sideways scroll"
            tick = pg.locator("#hp-tasks .hp-tick").first.bounding_box(); assert tick["width"] >= 36 and tick["height"] >= 36, tick
            if TAKE: pg.evaluate("document.querySelector('#hp-tasks').scrollIntoView()"); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOTS / "home-v3-390.png"))
            ctx.close(); jctx.close()
            b.close()
        assert not errors, errors
        print("e2e_home_v3: OK (Your tasks once with a tick and Undo, the agent's room, who is here now, phones)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
