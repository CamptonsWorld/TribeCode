"""Your Tribe ID moves to a new device with the sign-in picture (docs/TRIBE-ID-SAVED.md wave 4: devlink.js, tribeid.js).

A  Friends › Move to another device opens the sheet with Brings your Tribe ID on. Scanned: the new phone is signed in and
   has the same ID, signs with it, and says so. The tribe's computer was never sent the key or the picture's secret.
B  a device that already has another ID is asked: Keep this one keeps it, Use the other device's replaces it.
C  turned off, the new device gets its own ID. D  no sideways scroll and 36px buttons on a phone.
Usage: python3 app/test/e2e_tribeid_move.py   (SHOTS_DIR=<dir> keeps screenshots)
"""
import json, os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PORT = 6980 + int(os.environ.get("TRIBE_PORT_OFFSET", "0")); BASE = f"http://localhost:{PORT}"
SHOTS = os.environ.get("SHOTS_DIR"); errors, sent = [], []


def main():
    tmp = Path(tempfile.mkdtemp(prefix="tribe-idmove-", dir="/tmp"))
    srv = subprocess.Popen(["node", str(ROOT / "server" / "index.js"), "--port", str(PORT), "--dir", str(tmp / "tribe"), "--ollama", "http://localhost:9", "--public-url", BASE], stdout=open(tmp / "log", "a"), stderr=subprocess.STDOUT,
                           env={**os.environ, "TRIBE_NO_GH": "1", "TRIBE_TEST": "1", "TRIBE_NO_DOWNLOAD": "1", "TRIBE_NO_FIND": "1"})
    try:
        for _ in range(100):
            try: urllib.request.urlopen(BASE + "/api/health", timeout=1); break
            except Exception: time.sleep(0.1)
        with sync_playwright() as p:
            br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-proxy-server"])
            def page(who, w=1300, h=860, ctx=None):
                ctx = ctx or br.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if SHOTS else 1); pg = ctx.new_page()
                pg.on("pageerror", lambda e: errors.append(f"{who}: {e}")); pg.on("request", lambda r: sent.append(r.url + " " + (r.post_data or ""))); return pg
            up = "() => window.TribeClient && TribeClient.connected() && TribeClient.state().me && !document.getElementById('sgn-cover')"
            def myid(pg):
                for i in range(4):   # the page reloads once it is signed in
                    try: pg.wait_for_function(up, timeout=25000); return pg.evaluate("TribeID.ready().then(d => d.id)")
                    except Exception as e:
                        if "destroyed" not in str(e) or i == 3: raise
                        time.sleep(0.4)
            def picture(pg, old=None):
                pg.wait_for_function("o => { const q = document.querySelector('#sgn-qr'); return q && q.dataset.link && q.dataset.link !== o && !document.querySelector('#sgn-new').disabled; }", arg=old, timeout=20000); return pg.get_attribute("#sgn-qr", "data-link")

            a = page("first"); a.add_init_script("if (!localStorage.getItem('tribecode.settings.v1')) localStorage.setItem('tribecode.settings.v1', JSON.stringify({name: 'Camp', onboarded: true, tour: {done: true}}))")
            a.goto(BASE + "/?skipIntro=1"); one = myid(a); mid = a.evaluate("TribeClient.state().me.id")
            a.evaluate("TribeMessages.open({ tab: 'friends' })"); a.click('#mw-id [data-mw="idmove"]'); a.wait_for_selector("#sgn-sheet")
            assert a.get_attribute("#sgn-idsw", "aria-checked") == "true" and not a.query_selector("#sgn-allsw")
            link = picture(a); assert "." in link.split("#si=")[1], "the picture carries the secret"
            if SHOTS: a.wait_for_timeout(400); a.screenshot(path=SHOTS + "/idmove-desktop.png")

            # A: a new phone
            b = page("phone", 390, 844); b.goto(link); assert myid(b) == one, "the same Tribe ID on the new phone"
            b.wait_for_function("document.querySelector('.toast') && document.querySelector('.toast').textContent.includes('with your Tribe ID')", timeout=8000)
            assert b.evaluate("TribeClient.state().me.id") == mid and b.evaluate("TribeID.saved().lost") == ""
            sig = b.evaluate("TribeID.signBody('dm-x-y', { cid: 'c1', text: 'hi' })")["sig"]; assert sig["k"] == one and sig["s"]
            assert b.evaluate("TribeID.peek()") == one
            key = a.evaluate("TribeID.carry()"); secret = link.split(".")[-1]
            assert not [s for s in sent if key["d"] in s or secret in s.replace(link, "")], "the key and the secret never went to the tribe"
            everything = "".join(f.read_text(errors="replace") for f in [tmp / "log", *(tmp / "tribe").rglob("*.json*")] if f.is_file()); assert key["d"] not in everything and secret not in everything

            # B: a device with its own ID already
            for use in (False, True):
                ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2 if SHOTS else 1); c = page("other", ctx=ctx); c.goto(BASE + "/signin.html"); c.goto(BASE + "/?skipIntro=1"); c.wait_for_function("window.TribeID"); own = c.evaluate("TribeID.ready().then(d => d.id)"); assert own != one
                link = picture(a, link); c.goto("about:blank"); c.goto(link); c.wait_for_selector("#sgn-iduse", timeout=15000)
                if SHOTS and use: c.wait_for_timeout(300); c.screenshot(path=SHOTS + "/idmove-ask.png")
                c.click("#sgn-iduse" if use else "#sgn-idkeep"); assert myid(c) == (one if use else own); ctx.close()

            # C: off
            link = picture(a, link); a.click("#sgn-idsw"); link = picture(a, link); assert "." not in link.split("#si=")[1]
            d = page("off", 390, 844); d.goto(link); assert myid(d) != one

            # D: the sheet on a phone
            b.evaluate("TribeDevLink.open()"); b.wait_for_selector("#sgn-idsw"); picture(b)
            b.wait_for_function("document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('#sgn-sheet button')].every(x => !x.offsetParent || x.getBoundingClientRect().height >= 36)", timeout=5000)   # once the sheet has settled
            if SHOTS: b.wait_for_timeout(300); b.screenshot(path=SHOTS + "/idmove-phone.png")
            br.close()
        assert not [e for e in errors if "ResizeObserver" not in e], errors
        print("e2e_tribeid_move: OK")
    finally: srv.terminate()


if __name__ == "__main__": main()
