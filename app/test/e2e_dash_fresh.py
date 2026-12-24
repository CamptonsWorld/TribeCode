"""A tribe's dashboard, freshened: wave 3 of docs/HOME-AND-FLINT-PANE.md (app/ui/dashfresh.js).

With the Test look: who is here now beside the name, the work in three columns (Doing now, Up next, Done this week)
with who has each and Take it on untaken work, What's happening, and Flint's card gone from the page (its Do this next
is in Flint's pane, For this screen). New tasks arrive live. Phones: one column, no sideways scroll.

Usage: python app/test/e2e_dash_fresh.py [--shots]
"""
import os; os.environ.setdefault("TRIBE_LOOK_STILL", "0")   # about what opens by itself (docs/BATCH-TESTING.md)
import json, os, random, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 8150 + random.randint(0, 30)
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
    tmp = Path(tempfile.mkdtemp(prefix="dash-fresh-"))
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
        s, mem = api("/members", token=boot["token"]); ids = {m["name"]: m["id"] for m in mem["members"]}
        tid = {}
        for title, status, who in [("Fix the jump sound", "doing", "Jen"), ("Add a pause menu", "backlog", "Camp"), ("Write the about page", "backlog", None), ("Draw the title screen", "done", "Jen")]:
            s, r = api("/tasks", "POST", {"title": title, "status": status}, boot["token"]); assert s == 200, r; tid[title] = r["task"]["id"]
            if who: s, r = api("/tasks/" + tid[title], "PATCH", {"assignee": ids[who]}, boot["token"]); assert s == 200, r

        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])

            def page(name, token, **ctx_opts):
                ctx = b.new_context(**ctx_opts)
                seed = json.dumps({"name": name, "onboarded": True, "server": {"url": BASE, "token": token}})
                ctx.add_init_script(f"if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});")
                pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
                pg.goto(BASE + "/?skipIntro=1")
                return ctx, pg

            def dash(pg):
                pg.wait_for_function("window.TribeDashFresh && TribeClient.connected() && document.body.dataset.view === 'chat'", timeout=15000)   # the Test look lands on Messages first
                pg.evaluate("TribeApp.show('home')")
                pg.wait_for_selector("#pj-fresh #dfr-work", timeout=15000)

            jctx, jpg = page("Jen", jen["token"], viewport={"width": 1200, "height": 800})   # Jen is in the tribe now
            jpg.wait_for_function("window.TribeClient && TribeClient.connected()", timeout=15000)

            ctx, pg = page("Camp", boot["token"], viewport={"width": 1400, "height": 900})
            dash(pg)
            # Flint's card is off the page; its Do this next is in Flint's pane
            assert not pg.is_visible("#fd"), "Flint's card leaves the dashboard"
            pg.wait_for_function("[...document.querySelectorAll('.flp-for-list .flp-row')].some(r => /Keep going/.test(r.innerText))", timeout=8000)
            # the work, clear
            col = lambda k: pg.inner_text(f"#dfr-work .dfr-col.k-{k}")
            assert "Fix the jump sound" in col("doing") and "Jen" in col("doing"), col("doing")
            assert "Add a pause menu" in col("next") and "You" in col("next"), col("next")
            assert "Draw the title screen" in col("done"), col("done")
            assert pg.locator("#dfr-work .k-next .dfr-take").count() == 1, "Take it on the untaken task only"
            # here now: Jen's face beside the name
            pg.wait_for_function("(() => { const h = document.querySelector('#dfr-here-slot .dfr-here'); return h && /Jen/.test(h.getAttribute('aria-label')); })()", timeout=10000)
            box = pg.locator("#dfr-here-slot .dfr-here-f").first.bounding_box(); assert box["width"] >= 36 and box["height"] >= 36, box
            # What's happening
            assert pg.locator("#dfr-happen .dfr-ev").count() >= 1, pg.inner_text("#dfr-happen")
            assert pg.locator("#dfr-happen .dfr-ev").count() <= 5
            # the old Recent changes and Up next don't repeat it
            assert not pg.is_visible("#pj-sec-stream")
            if TAKE: pg.evaluate("document.querySelector('#pj-overview').closest('.view, main, [id^=view]').scrollTop = 0"); pg.wait_for_timeout(400); pg.screenshot(path=str(SHOTS / "tribe-dash-fresh-1400.png"))
            # live: a task Jen adds shows up without a reload
            s, r = api("/tasks", "POST", {"title": "Tune the boss fight", "status": "backlog"}, jen["token"]); assert s == 200, r
            pg.wait_for_function("/Tune the boss fight/.test(document.querySelector('#dfr-work .k-next').innerText)", timeout=8000)
            # Take it: the sheet, then it's yours
            pg.locator("#dfr-work .dfr-task", has_text="Write the about page").locator(".dfr-take").click()
            pg.wait_for_selector("#tki-sheet [data-how='me']", timeout=5000)
            pg.click("#tki-sheet [data-how='me']")
            for _ in range(40):
                s, all_ = api("/tasks", token=boot["token"])
                t = next(x for x in all_["tasks"] if x["id"] == tid["Write the about page"])
                if t.get("assignee") == ids["Camp"] or (t.get("took") or {}).get("by") == ids["Camp"]: break
                time.sleep(0.25)
            else: raise AssertionError(f"Take it did not take it: {t}")
            if TAKE: pg.wait_for_timeout(4500); pg.locator("#pj-fresh").screenshot(path=str(SHOTS / "tribe-dash-fresh-work-1400.png"))   # the new block on its own
            # away and back: the place to drop files is still there, and Ctrl K writes the standup where you can see it
            pg.evaluate("TribeApp.show('tasks')"); pg.wait_for_timeout(600); pg.evaluate("TribeApp.show('home')"); pg.wait_for_timeout(1500)
            assert pg.evaluate("!!document.querySelector('#pj-ctx-body #dropzone') && !!document.querySelector('#pj-sf #standup-go')"), "the drop zone and the standup left the dashboard"
            pg.keyboard.press("Control+k"); pg.fill("#pal-input", "Write today's standup"); pg.locator("#pal-list .pal-item", has_text="Write today's standup").first.click()
            pg.wait_for_function("document.querySelector('#pj-sf #standup-text').innerText.trim()", timeout=8000); pg.locator("#pj-sf #standup-text").wait_for(state="visible", timeout=5000)
            ctx.close()

            # the phone: one column, no sideways scroll
            ctx, pg = page("Camp", boot["token"], viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            dash(pg)
            wide = pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"); assert wide, "no sideways scroll"
            xs = pg.evaluate("[...document.querySelectorAll('#dfr-work .dfr-col')].filter(c => c.offsetHeight).map(c => Math.round(c.getBoundingClientRect().left))")
            assert len(set(xs)) == 1, f"one column on phones: {xs}"
            if TAKE: pg.evaluate("document.querySelector('#dfr-work').scrollIntoView()"); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOTS / "tribe-dash-fresh-390.png"))
            ctx.close(); jctx.close()
            b.close()
        assert not errors, errors
        print("e2e_dash_fresh: OK (here now, the work in three columns with Take it, What's happening, Flint's card in its pane, live, phones)")
    finally:
        srv.terminate()


if __name__ == "__main__":
    main()
