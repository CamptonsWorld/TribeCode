"""Every entry of the Ctrl K search does something.

Four entries once did nothing at all (2026-12-24): what they opened had moved away, or was not on the screen, and nobody
noticed, because a search box shows no error. So this picks each one, the way you do, and looks whether anything is
different afterwards: the page, the address, the text, a window, a message, where the cursor stands, the look.
The quick guides, lessons and templates are all made alike: one of each. Three pages work side by side, about a minute.
Usage: python app/test/e2e_ctrl_k_all.py [words: only entries with one of them]"""
import json, os, subprocess, sys, tempfile, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6280 + int(os.environ.get("TRIBE_PORT_OFFSET", "0"))   # and the next two
LANES = 3
ALIKE = ("Guide", "Lesson", "Template")
# what a browser would show outside the page (a new tab, the picker for a screen) is written down instead
OUTSIDE = """window.__out = ''; window.open = u => { window.__out = 'opened ' + u; return null; };
if (navigator.mediaDevices) navigator.mediaDevices.getDisplayMedia = async () => { window.__out = 'asked for a screen'; throw new DOMException('no', 'NotAllowedError'); };"""
# the list asks for each of its entries whether it was picked lately: that way it says all of them
ENTRIES = """async () => { const P = window.TribePaletteCore, was = P.boost, all = new Set(); P.boost = (r, id) => { all.add(id); return was(r, id); };
  TribePalette.open(); await new Promise(r => setTimeout(r, 1500)); TribePalette.close(); P.boost = was; return [...all]; }"""
SEEN = """() => { const a = document.activeElement, b = document.body;
  return JSON.stringify([b.dataset.view, location.hash, b.className, document.documentElement.className, a && a.tagName + a.id + a.className, window.__out, b.innerText.replace(/\\d+/g, '')]); }"""


def api(base, path, method="GET", body=None, token=None):
    r = urllib.request.Request(base + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                               headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    return json.loads(urllib.request.urlopen(r, timeout=10).read())


def lane(n, only):
    base, dead, count = f"http://localhost:{PORT + n}", [], 0
    tmp = tempfile.mkdtemp(prefix="ctrlk-")
    srv = subprocess.Popen(["node", str(ROOT / "server/index.js"), "--port", str(PORT + n), "--dir", tmp + "/tribe", "--ollama", "http://127.0.0.1:9"], stdout=subprocess.DEVNULL,
                           stderr=subprocess.STDOUT, env=dict(os.environ, HOME=tmp, TRIBE_NO_DOWNLOAD="1", TRIBE_TEST="1", TRIBE_NO_GH="1"))
    try:
        for _ in range(100):
            try: api(base, "/health"); break
            except Exception: time.sleep(0.1)
        me = api(base, "/bootstrap", "POST", {"name": "Maya", "color": "#F26B1D"})["token"]
        api(base, "/join", "POST", {"code": api(base, "/invites", "POST", {}, me)["invite"]["code"], "name": "Sam", "color": "#38C6B1"})
        api(base, "/tasks", "POST", {"title": "Paint the door"}, me); api(base, "/docs", "POST", {"title": "Story bible", "body": "Once"}, me)
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"])
            cx = b.new_context(viewport={"width": 1440, "height": 900}); cx.add_init_script(OUTSIDE)
            cx.add_init_script("try { localStorage.setItem('tribecode.settings.v1', JSON.stringify({ name: 'Maya', onboarded: true, server: { url: '%s', token: '%s' } })); } catch {}" % (base, me))
            pg = cx.new_page()

            def fresh(view="home"):
                pg.goto("about:blank"); pg.goto(base + "/?skipIntro=1")
                pg.wait_for_function("window.TribeClient && TribeClient.connected() && TribeClient.state().me && window.TribePalette && window.TribeProjects && TribeProjects.loaded()", timeout=30000)
                pg.evaluate("v => TribeApp.show(v)", view); pg.wait_for_timeout(600)

            fresh(); pg.evaluate(ENTRIES); entries, had = [], set()   # read twice: some names wait for an answer ("Put it online with a link", then "Get a link to try your app")
            for e in sorted(pg.evaluate(ENTRIES)):
                kind = e.split("|")[0]
                if kind in ALIKE and kind in had: continue
                had.add(kind); entries.append(e)
            assert len(entries) > 80 and {"Person", "Message", "Doc", "Task"} <= had, entries
            for e in [e for i, e in enumerate(entries) if i % LANES == n and (not only or any(w in e.lower() for w in only))]:
                kind, label = e.split("|", 1); count += 1
                fresh("tasks" if label == "Dashboard" else "home"); before = pg.evaluate(SEEN)
                pg.keyboard.press("Control+k"); pg.wait_for_selector("#pal-input", state="visible"); pg.fill("#pal-input", label)
                pick = "([kind, label]) => [...document.querySelectorAll('#pal-list .pal-item')].filter(x => x.querySelector('.k').textContent === kind && x.querySelector('.l').textContent === label)"
                try: pg.wait_for_function(f"a => ({pick})(a).length", arg=[kind, label], timeout=6000)
                except Exception:
                    if e in pg.evaluate(ENTRIES): dead.append(f"{e} (typed in full, it isn't in the list)")
                    continue
                if pg.evaluate(f"a => ({pick})(a).length", [kind, label]) > 1: dead.append(f"{e} (stands there twice)")
                pg.evaluate(f"a => ({pick})(a)[0].click()", [kind, label])
                try: pg.wait_for_function(f"was => {{ const p = document.querySelector('#palette'); return !p || (p.classList.contains('hidden') && ({SEEN})() !== was); }}", arg=before, timeout=5000, polling=100)   # no #palette: another page altogether
                except Exception: dead.append(e)
            b.close()
    finally: srv.terminate()
    return count, dead


def main():
    only = [w.lower() for w in sys.argv[1:]]
    with ThreadPoolExecutor(LANES) as pool: done = list(pool.map(lambda n: lane(n, only), range(LANES)))
    dead = [d for _, ds in done for d in ds]
    assert not dead, "nothing happens after picking, or another fault:\n  " + "\n  ".join(dead)
    print(f"e2e_ctrl_k_all: OK ({sum(n for n, _ in done)} entries picked, each one does something)")


if __name__ == "__main__": main()
