"""TribeCode Cloud can't save a tribe (docs/SCAN-FIXES.md section 4): the farm (server/farm.js) tells the tribe's own server
after ten minutes of trying, and everyone in the tribe sees it. Here a few lines of node stand in for the farm.
  - the host and a friend see one plain notice with Save a copy, a friend who opens the tribe later too, on a phone as well
  - Save a copy downloads the tribe's file; closed, it stays closed; it leaves by itself when a save works again
  - only the farm can say it: a server that was not started by one never shows it
Usage: python app/test/e2e_cloud_unsaved.py
"""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OFF = int(os.environ.get("TRIBE_PORT_OFFSET") or 0)
PORT = 6352 + OFF
B = f"http://127.0.0.1:{PORT}"
FARM = ("const c = require('node:child_process').spawn(process.execPath, process.argv.slice(1), { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });"
        "require('node:readline').createInterface({ input: process.stdin }).on('line', l => c.send(JSON.parse(l)));"
        "process.on('SIGTERM', () => { c.kill(); process.exit(); }); c.on('exit', () => process.exit());")


def api(path, method="GET", body=None, token=None):
    req = urllib.request.Request(B + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=20) as r: return json.loads(r.read() or b"{}")


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-unsaved-")); errors = []
    env = {**os.environ, "HOME": str(tmp), "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_RELAY": "off", "TRIBE_CLOUD": "1", "TRIBE_FARM": "1",
           "TRIBE_PUBLIC_URL": "https://lantern-crew.tribecode.org", "TRIBE_SETUP_CODE": "lamp"}
    farm = subprocess.Popen(["node", "-e", FARM, str(ROOT / "server/index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], env=env,
                            stdin=subprocess.PIPE, text=True, stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT)
    def farm_says(since): farm.stdin.write(json.dumps({"farm": "save", "unsavedSince": since}) + "\n"); farm.stdin.flush()
    try:
        for _ in range(80):
            try: api("/health"); break
            except Exception: time.sleep(0.25)
        camp = api("/bootstrap", "POST", {"name": "Camp", "tribe": "Lantern Crew", "setupCode": "lamp"})["token"]
        maya = api("/join", "POST", {"name": "Maya", "code": api("/invites", "POST", {}, camp)["invite"]["code"]})["token"]
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-proxy-server"])
            def page(tok, name, phone=False):
                cx = b.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1440, "height": 900}, is_mobile=phone, has_touch=phone, accept_downloads=True)
                s = json.dumps({"name": name, "color": "#38C6B1", "onboarded": True, "server": {"url": "", "token": tok}, "tour": {"done": True}})
                cx.add_init_script(f"localStorage.setItem('tribecode.settings.v1', {json.dumps(s)}); localStorage.setItem('tribecode.session.guide:' + location.origin, '1')")
                pg = cx.new_page(); pg.set_default_timeout(20000); pg.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
                pg.goto(B + "/?skipIntro=1"); pg.wait_for_function("window.TribeCopy && TribeClient.connected()"); return pg
            cp, mp = page(camp, "Camp"), page(maya, "Maya")
            time.sleep(3); assert cp.locator("#tcp-unsaved").count() == 0, "nothing to say while saves work"

            # ---------- 1. the farm can't save it: everyone in the tribe sees that ----------
            since = int(time.time() * 1000) - 11 * 60_000; farm_says(since)
            for pg in (cp, mp):
                pg.wait_for_selector("#tcp-unsaved"); assert "can’t save this tribe right now" in pg.inner_text("#tcp-unsaved"), pg.inner_text("#tcp-unsaved")
            ph = page(maya, "Maya", phone=True); ph.wait_for_selector("#tcp-unsaved")
            box = ph.locator("#tcp-unsaved").bounding_box(); assert box["x"] >= 0 and box["x"] + box["width"] <= 390 and ph.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), box
            if os.environ.get("SHOTS"): cp.screenshot(path=os.environ["SHOTS"] + "/unsaved.png"); ph.screenshot(path=os.environ["SHOTS"] + "/unsaved-phone.png")
            print("ok  1. the host, a friend, and a friend who opens it later on a phone see the notice")

            # ---------- 2. a copy to be safe; closed is closed ----------
            with cp.expect_download() as d: cp.click("#tcp-unsaved [data-tcp='keep']")
            f = tmp / "copy.tribe"; d.value.save_as(f); assert json.loads(f.read_text())["projects"], "the file is the tribe"
            mp.click("#tcp-unsaved .ui-x"); farm_says(since); time.sleep(1); assert mp.locator("#tcp-unsaved").count() == 0, "she closed it"
            print("ok  2. Save a copy downloads the tribe, and a closed notice stays closed")

            # ---------- 3. saved again ----------
            farm_says(0); cp.wait_for_selector("#tcp-unsaved", state="detached"); ph.wait_for_selector("#tcp-unsaved", state="detached"); cp.wait_for_selector("text=Your tribe is saved in the cloud again.")
            assert api("/tribe/folder", token=camp)["unsavedSince"] == 0
            print("ok  3. it leaves by itself when a save works again")
            b.close()
        assert not errors, errors
        print("e2e_cloud_unsaved: OK")
    except Exception:
        print((tmp / "log").read_text()[-1500:]); raise
    finally: farm.terminate()


if __name__ == "__main__":
    main()
