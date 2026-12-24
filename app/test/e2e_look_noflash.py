"""No look flash (docs/VERSION-JUMP.md): the second launch paints the Test look from the first frame.

Before the fix, html.session-tribe came on only after the tribe said hello, so each launch showed the classic screen first
and then jumped to the Test look. A page from the tribe's own server now says which look it has (<meta name="tribe-look">),
so the very first launch paints it too (docs/FIRST-VISIT.md); a page that doesn't say, like the desktop app's, goes by what
session.js saved the last time. This checks that the class is already on when <body> first exists: at the first launch, at
the next one, and at the next one without the page saying it; and that a tribe with the look turned off never gets it.

Usage: python app/test/e2e_look_noflash.py
"""
import json, os, random, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def run(look_off):
    port = 7990 + random.randint(0, 40)
    base = f"http://localhost:{port}"

    def api(path, method="GET", body=None, token=None):
        req = urllib.request.Request(base + "/api" + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                     headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
        with urllib.request.urlopen(req, timeout=10) as r: return r.status, json.loads(r.read() or b"null")

    tmp = Path(tempfile.mkdtemp(prefix="tribe-noflash-"))
    env = {**os.environ, "HOME": str(tmp), "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "NO_PROXY": "127.0.0.1,localhost"}
    env.pop("TRIBE_TEST_TRIBE", None)
    if look_off: env["TRIBE_FEATURES_OFF"] = "look"
    log = open(tmp / "server.log", "w+")
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(port), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9"], stdout=log, stderr=subprocess.STDOUT, env=env)
    try:
        for _ in range(80):
            try:
                if api("/health")[0] == 200: break
            except Exception: pass
            time.sleep(0.25)
        s, boot = api("/bootstrap", "POST", {"name": "Camp"}); assert s == 200, boot
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            ctx = b.new_context(viewport={"width": 1400, "height": 900})
            seed = json.dumps({"name": "Camp", "onboarded": True, "server": {"url": base, "token": boot["token"]}})
            ctx.add_init_script(f"if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', {json.dumps(seed)});")
            # record the class the moment <body> exists, before the shell paints
            ctx.add_init_script("new MutationObserver((_, o) => { if (document.body) { window.__lookAtStart = document.documentElement.classList.contains('session-tribe'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });")
            pg = ctx.new_page()
            pg.goto(base + "/?skipIntro=1")
            if look_off:
                pg.wait_for_timeout(2500)
                assert not pg.evaluate("document.documentElement.classList.contains('session-tribe')"), "look off: no Test look"
            first = pg.evaluate("window.__lookAtStart")
            assert first is (not look_off), f"class at the first launch's start was {first} (look_off={look_off})"
            pg.wait_for_function(f"localStorage.getItem('tribecode.lookStart:{base}') !== null", timeout=15000)   # the tribe has answered
            saved = pg.evaluate(f"localStorage.getItem('tribecode.lookStart:{base}')")
            assert saved == ("0" if look_off else "1"), saved
            pg.reload()
            at_start = pg.evaluate("window.__lookAtStart")
            assert at_start is (not look_off), f"class at start was {at_start} (look_off={look_off})"
            # a page that doesn't say it: what was saved counts
            ctx.add_init_script("""new MutationObserver(() => { const m = document.querySelector('meta[name="tribe-look"]'); if (m) m.name = 'nothing'; }).observe(document, { childList: true, subtree: true });""")
            pg.reload(); assert pg.evaluate("!document.querySelector('meta[name=tribe-look]') && !!document.querySelector('meta[name=nothing]')"), "the page no longer says it"
            assert pg.evaluate("window.__lookAtStart") is (not look_off), "what was saved the last time counts"
            print(f"ok: look {'off' if look_off else 'on'}, class at first paint = {at_start}")
            b.close()
    finally:
        srv.terminate()


if __name__ == "__main__":
    run(look_off=False)
    run(look_off=True)
    print("e2e_look_noflash: all passed")
