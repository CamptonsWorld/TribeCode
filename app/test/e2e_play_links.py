"""End-to-end: what the Publish sheet says about a play link the relay keeps (docs/PLAY-LINKS.md, app/ui/publish.js).

A tribe with a tribecode.org address publishes; the relay's answer is a stand-in here (play_links_live_test.js runs the
real one). While the relay is still taking the copy the sheet says the link works while the tribe is online; once it is
kept it says it works with nobody's computer on. An older relay that knows nothing: the sheet says what it always said.
Usage: python app/test/e2e_play_links.py
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 5461 + int(os.environ.get('TRIBE_PORT_OFFSET', '0'))
BASE = f"http://localhost:{PORT}"
HOST = "https://campfire.tribecode.org"


def api(path, body=None, token=None):
    req = urllib.request.Request(BASE + "/api" + path, method="POST" if body is not None else "GET", data=json.dumps(body).encode() if body is not None else None, headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read() or b"{}")


def main():
    tmp, app = tempfile.mkdtemp(prefix="tribe-play-", dir="/tmp"), tempfile.mkdtemp(prefix="play-src-", dir="/tmp")
    Path(app, "index.html").write_text("<!doctype html><title>Moss</title><h1>Moss</h1>")
    for a in (["init", "-q", "-b", "main"], ["add", "-A"], ["commit", "-q", "-m", "x"]): subprocess.run(["git", "-C", app, "-c", "user.email=t@t", "-c", "user.name=T", *a], check=True)
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", tmp, "--ollama", "http://localhost:9"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           env={**os.environ, "TRIBE_TEST": "1", "TRIBE_NO_GH": "1", "TRIBE_PUBLIC_URL": HOST, "TRIBE_RELAY": "off", "TRIBE_SETUP_CODE": "abc123"})
    try:
        for _ in range(100):
            try: api("/health"); break
            except Exception: time.sleep(0.1)
        tok = api("/bootstrap", {"name": "Camp", "setupCode": "abc123"})["token"]
        pid = api("/projects", {"path": app}, tok)["project"]["id"]
        r = api("/publish", {"project": pid, "slug": "moss", "force": True}, tok)
        assert r["url"] == HOST + "/play/moss/", r
        with sync_playwright() as p:
            try: b = p.chromium.launch()
            except Exception: b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
            pg = b.new_page(viewport={"width": 390, "height": 844}); errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            answer = {"kept": False, "version": 0}
            pg.route(HOST + "/_relay/play/moss", lambda rt: rt.fulfill(status=200 if answer else 404, content_type="application/json", headers={"Access-Control-Allow-Origin": "*"}, body=json.dumps(answer) if answer else "not found"))
            pg.add_init_script(f"try {{ localStorage.setItem('tribecode.settings.v1', JSON.stringify({{name:'Camp', color:'#F26B1D', onboarded:true, theme:'dark', server:{{url:'{BASE}', token:'{tok}'}}, checklist:{{setup:true}}, tour:{{done:true}}}})); localStorage.setItem('tribecode.project:{BASE}', '{pid}'); localStorage.setItem('tribecode.lang', 'en'); }} catch (e) {{}}")
            pg.goto(BASE); pg.wait_for_function("window.TribePublish && window.TribeClient.connected() && window.TribeClient.state().me", timeout=20000)
            note = lambda t: pg.wait_for_function("t => (document.querySelector('[data-pb-keep]') || {}).textContent === t", arg=t, timeout=9000)
            pg.evaluate(f"TribePublish.open('{pid}')")
            note("Works for anyone with the link while your tribe is online.")
            answer.update(kept=True, version=1)
            note("Works for anyone with the link, even when nobody’s computer is on.")
            if os.environ.get("SHOTS_DIR"): pg.screenshot(path=os.environ["SHOTS_DIR"] + "/play-link-kept.png")
            answer.clear(); pg.evaluate(f"TribePublish.open('{pid}')")
            note("Works for anyone with the link."); pg.wait_for_timeout(500); note("Works for anyone with the link.")
            assert not errors, errors
            b.close()
        print("ok e2e_play_links")
    finally:
        srv.terminate()


main()
